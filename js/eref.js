/* المرجع الكهربائي الاسترشادي — من electrocare_electrical_measurement_reference.pdf
   القيم هنا استرشادية على مستوى نوع الجهاز، مش موثقة لموديل. أي قراءة برّه النطاق = «احتمال قوي — محتاج تأكيد». */
import { el, arNum, openSheet, emptyState, loadingState } from "./ui.js?v=55";

let EREF = null;
let ACK = false; // بوابة السلامة — بتتفتح مرة في الجلسة

export async function loadERef() {
  if (EREF) return EREF;
  const r = await fetch("./seed/electrical_ref.json?v=55");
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
  const q = String(elementText || "").toLowerCase();
  let best = null, bestScore = 0;
  for (const r of dev.rows) {
    const words = String(r.element).toLowerCase().split(/[\s/()،]+/).filter((w) => w.length > 2);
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
