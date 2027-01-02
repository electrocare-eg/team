/* المرجع الكهربائي الاسترشادي — من electrocare_electrical_measurement_reference.pdf
   القيم هنا استرشادية على مستوى نوع الجهاز، مش موثقة لموديل. أي قراءة برّه النطاق = «احتمال قوي — محتاج تأكيد». */
import { el, arNum, openSheet, emptyState, loadingState } from "./ui.js?v=570";

let EREF = null;
let ACK = false; // بوابة السلامة — بتتفتح مرة في الجلسة

export async function loadERef() {
  if (EREF) return EREF;
  const r = await fetch("../seed/electrical_ref.json?v=570");
  if (!r.ok) { const _e = new Error("data-missing"); _e.code = "data-missing"; throw _e; }
  EREF = await r.json();
  return EREF;
}

export const safetyAcknowledged = () => ACK;

/* بوابة إلزامية قبل أي اختبار حي */
export function safetyGate(onOk) {
  loadERef().then((d) => {
    if (ACK) { onOk(); return; }
    openSheet("بروتوكول السلامة — إلزامي", d.safety.title, (close) => el("div", {},
      el("div", { class: "card" }, ...d.safety.rules.map((r, i) => el("div", { style: "margin-bottom:8px" }, arNum(i + 1) + ". " + r))),
      el("div", { class: "card", style: "background:#FFF1F1;border-color:#e55" },
        el("div", { class: "tiny", style: "font-weight:700" }, "تحذيرات حرجة"),
        ...d.safety.critical.map((c) => el("div", { class: "tiny", style: "margin-top:6px" }, "• " + c))),
      el("button", { class: "btn primary", style: "width:100%;margin-top:10px", onclick: () => { ACK = true; close(); onOk(); } }, "فهمت — اكمل")
    ));
  });
}

/* بحث استرشادي عن أقرب صف للمكوّن داخل مرجع الجهاز */
export function advisoryFor(deviceName, elementText) {
  if (!EREF) return null;
  const dev = EREF.devices.find((x) => x.appliance === deviceName);
  if (!dev) return null;
  const norm = (t) => String(t || "").toLowerCase()
    .replace(/[\u064B-\u0652]/g, "")
    .replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
    .replace(/[()\/،.\-]/g, " ")
    .replace(/(^|\s)ال/g, "$1");
  const q = norm(elementText);
  let best = null, bestScore = 0;
  for (const r of dev.rows) {
    const words = norm(r.element).split(/\s+/).filter((w) => w.length > 3);
    let score = 0;
    for (const w of words) if (q.includes(w)) score++;
    if (score > bestScore) { bestScore = score; best = r; }
  }
  if (!best || !bestScore) return null;
  return { ...best, refId: dev.ref_id, title: dev.title, source: EREF.meta.source, advisory: true };
}

/* استخراج نطاق رقمي من نص القراءة السليمة */
export function parseBand(healthy) {
  const t = String(healthy || "").replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/،/g, ",");
  const m = t.match(/(\d+(?:\.\d+)?)\s*(?:إلى|-|–|~)\s*(\d+(?:\.\d+)?)/);
  if (m) return { min: Number(m[1]), max: Number(m[2]) };
  const one = t.match(/أقل من\s*(\d+(?:\.\d+)?)/);
  if (one) return { max: Number(one[1]) };
  return null;
}

export function compressorCard() {
  const c = EREF && EREF.compressorRule;
  if (!c) return null;
  return el("div", {},
    el("div", { class: "section-title" }, c.title),
    el("div", { class: "card" }, ...c.steps.map((s, i) => el("div", { style: "margin-bottom:6px" }, arNum(i + 1) + ". " + s)),
      el("div", { class: "tiny", style: "margin-top:6px" }, c.appliesTo)));
}

export async function renderERef(deviceName) {
  const page = el("div", { class: "page" }, loadingState());
  const d = await loadERef();
  const dev = d.devices.find((x) => x.appliance === deviceName);
  const brandNotes = d.brandNotes || [];
  const kids = [
    el("div", { class: "card", style: "background:#FFF1F1;border-color:#e55" },
      el("div", { class: "tiny", style: "font-weight:700" }, "بروتوكول السلامة (إلزامي)"),
      ...d.safety.rules.map((r) => el("div", { class: "tiny", style: "margin-top:6px" }, "• " + r)),
      ...d.safety.critical.map((r) => el("div", { class: "tiny", style: "margin-top:6px" }, "• " + r))),
    compressorCard()
  ];
  if (dev) {
    kids.push(el("div", { class: "section-title" }, dev.title + " — " + arNum(dev.rows.length) + " عنصر"));
    kids.push(el("div", {}, dev.rows.map((r) => el("div", { class: "card" },
      el("div", { class: "row between" },
        el("div", {}, el("h3", {}, r.element)),
        el("span", { class: "pill" }, r.mode)),
      el("div", { class: "tiny", style: "margin-top:6px" }, "القراءة السليمة: " + r.healthy),
      el("div", { class: "tiny" }, "التشخيص المحتمل: " + r.diagnosis)))));
  } else {
    kids.push(el("div", { class: "section-title" }, "المرجع الاسترشادي — 27 جهاز"));
    kids.push(el("div", {}, ...d.devices.map((x) => el("div", { class: "card" },
      el("div", {}, el("h3", {}, x.title), el("div", { class: "tiny" }, x.section + " · " + arNum(x.rows.length) + " عنصر"))))));
  }
  kids.push(el("div", { class: "section-title" }, "ملاحظات مربوطة بماركة"));
  kids.push(el("div", { class: "card" }, ...brandNotes.map((b) => el("div", { style: "margin-bottom:8px" },
    el("div", {}, b.scope + " · " + b.item + ": " + b.value),
    el("div", { class: "tiny" }, b.note)))));
  kids.push(el("div", { class: "tiny", style: "margin-top:10px" },
    "القيم دي استرشادية من المرجع المرفق — مش موثقة لموديل. التأكيد النهائي محتاج قيمة موثقة للموديل بمصدرها."));
  page.replaceChildren(...kids);
  return page;
}

/* ---------- مرجع التبريد الميكانيكي ---------- */
let RREF = null;
export async function loadRefrig() {
  if (RREF) return RREF;
  const r = await fetch("../seed/refrigeration_ref.json?v=570");
  if (!r.ok) { const _e = new Error("data-missing"); _e.code = "data-missing"; throw _e; }
  RREF = await r.json();
  return RREF;
}

const coolingDevices = ["الثلاجة المنزلية", "ثلاجة العرض التجارية", "الديب فريزر الأفقي", "الفريزر الرأسي", "الميني بار", "كولدير / مبرد مياه"];
export const isCooling = (device) => coolingDevices.includes(device);

export async function renderRefrig() {
  const page = el("div", { class: "page" }, loadingState());
  const d = await loadRefrig();
  page.replaceChildren(
    el("button", { class: "back", onclick: () => location.hash = "#/dx" }, "→ رجوع للمكتبة"),
    el("h2", { class: "title" }, "مرجع التبريد الميكانيكي"),
    el("div", { class: "subtitle" }, "مرجع استرشادي — " + d.meta.source),
    el("div", { class: "card", style: "background:#FFF1F1;border-color:#e55" },
      el("div", { class: "tiny", style: "font-weight:700" }, d.safety.title),
      ...d.safety.rules.map((r) => el("div", { class: "tiny", style: "margin-top:6px" }, "• " + r)),
      ...d.safety.critical.map((r) => el("div", { class: "tiny", style: "margin-top:6px" }, "• " + r))),
    el("div", { class: "section-title" }, "دورة التبريد (الأربع خطوات)"),
    el("div", {}, d.cycle.map((c, i) => el("div", { class: "card" },
      el("h3", {}, arNum(i + 1) + ". " + c.component),
      el("div", { class: "tiny", style: "margin-top:4px" }, c.role)))),
    el("div", { class: "section-title" }, "جدول الضغوط حسب نوع الفريون"),
    el("div", { class: "tiny", style: "margin-bottom:6px" }, d.pressure.note),
    el("div", {}, d.pressure.table.map((p) => el("div", { class: "card" },
      el("div", { class: "row between" }, el("h3", {}, p.refrigerant), el("span", { class: "pill" }, p.device)),
      el("div", { class: "tiny", style: "margin-top:6px" }, "السحب: " + p.low),
      el("div", { class: "tiny" }, "الطرد: " + p.high),
      el("div", { class: "tiny" }, "السكون: " + p.static)))),
    el("div", { class: "section-title" }, "السوبرهيت والسابكول"),
    ...["superheat", "subcool"].map((k) => {
      const x = d.superheatSubcool[k];
      return el("div", { class: "card" },
        el("h3", {}, x.title),
        el("div", { class: "tiny", style: "margin-top:4px" }, "المعادلة: " + x.formula),
        el("div", { class: "tiny" }, "القيم السليمة: " + x.healthy),
        ...x.steps.map((s, i) => el("div", { class: "tiny" }, arNum(i + 1) + ". " + s)),
        el("div", { class: "tiny", style: "margin-top:4px" }, x.high),
        el("div", { class: "tiny" }, x.low));
    }),
    el("div", { class: "section-title" }, "الأعطال الميكانيكية السبعة"),
    el("div", {}, d.faults.map((f) => el("div", { class: "card" },
      el("h3", {}, f.name),
      el("div", { class: "tiny", style: "margin-top:6px" }, "السحب: " + f.low + " · الأمبير: " + f.amp + " · السوبرهيت: " + f.superheat),
      el("div", { class: "tiny" }, "الملاحظات: " + f.visual),
      el("div", { class: "tiny" }, "الإجراء: " + f.action)))),
    el("div", { class: "section-title" }, "خطوات الخدمة القياسية"),
    el("div", {}, d.serviceSteps.map((s) => el("div", { class: "card" },
      el("h3", {}, s.title),
      ...s.steps.map((x, i) => el("div", { class: "tiny", style: "margin-top:4px" }, arNum(i + 1) + ". " + x))))),
    el("div", { class: "tiny", style: "margin-top:12px" },
      "كل الأرقام هنا استرشادية على مستوى نوع الجهاز/الفريون — مش موثقة لموديل. القراءة برّه النطاق = «احتمال قوي — محتاج تأكيد».")
  );
  return page;
}

/* ---------- مرجع لوحات التحكم والإنفرتر ---------- */
let BREF = null;
export async function loadBoards() {
  if (BREF) return BREF;
  const r = await fetch("../seed/control_boards_ref.json?v=570");
  if (!r.ok) { const _e = new Error("data-missing"); _e.code = "data-missing"; throw _e; }
  BREF = await r.json();
  return BREF;
}

export async function renderBoards() {
  const page = el("div", { class: "page" }, loadingState());
  const d = await loadBoards();
  const rowCard = (r, extra) => el("div", { class: "card" },
    el("div", { class: "row between" }, el("h3", {}, r.element || r.item), el("span", { class: "pill" }, r.mode)),
    r.check ? el("div", { class: "tiny", style: "margin-top:4px" }, "طريقة الفحص: " + r.check) : null,
    el("div", { class: "tiny" }, "القراءة السليمة: " + r.healthy),
    el("div", { class: "tiny" }, "التشخيص: " + r.diagnosis));
  page.replaceChildren(
    el("button", { class: "back", onclick: () => location.hash = "#/dx" }, "→ رجوع للمكتبة"),
    el("h2", { class: "title" }, "لوحات التحكم والإنفرتر"),
    el("div", { class: "subtitle" }, "مرجع استرشادي — " + d.meta.source),
    el("div", { class: "card", style: "background:#FFF1F1;border-color:#e55" },
      el("div", { class: "tiny", style: "font-weight:700" }, d.safety.title),
      ...d.safety.rules.map((r) => el("div", { class: "tiny", style: "margin-top:6px" }, "• " + r))),
    el("div", { class: "section-title" }, d.powerStage.title),
    el("div", {}, d.powerStage.rows.map((r) => rowCard(r))),
    el("div", { class: "section-title" }, d.ipm.title),
    el("div", { class: "card" },
      el("div", { class: "tiny" }, d.ipm.terminals),
      el("div", { style: "margin-top:6px;font-weight:700" }, d.ipm.upper.name),
      ...d.ipm.upper.steps.map((s) => el("div", { class: "tiny" }, "• " + s)),
      el("div", { style: "margin-top:6px;font-weight:700" }, d.ipm.lower.name),
      ...d.ipm.lower.steps.map((s) => el("div", { class: "tiny" }, "• " + s)),
      ...d.ipm.verdicts.map((s) => el("div", { class: "tiny", style: "margin-top:6px;color:#b00" }, "★ " + s))),
    el("div", { class: "section-title" }, d.liveVoltages.title),
    el("div", {}, d.liveVoltages.rows.map((r) => rowCard(r))),
    el("div", { class: "section-title" }, d.loads.title),
    el("div", {}, d.loads.rows.map((r) => rowCard(r))),
    el("div", { class: "section-title" }, d.decisionTree.title),
    el("div", {}, d.decisionTree.steps.map((s) => el("div", { class: "card" },
      el("h3", {}, "الخطوة " + s.step + " — " + s.title),
      el("div", { class: "tiny", style: "margin-top:4px" }, s.detail)))),
    el("div", { class: "tiny", style: "margin-top:12px" }, "قيم استرشادية على مستوى الكارتة — مش موثقة لموديل.")
  );
  return page;
}
