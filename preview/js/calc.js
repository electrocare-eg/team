/* حاسبة القياس — بتقارن قراءة الفني بالقيمة المسجلة في القاعدة الفنية.
   بتقرا seed/diag/measurements_index.json (نفس قيم الموسوعة، من غير أي إضافة).
   بتقول: في النطاق / أعلى / أقل — وبتوضّح النطاق اللي قارنت بيه. مفيش أي حكم على القطعة. */
import { el, arNum, loadingState, emptyState, appbar } from "./ui.js?v=587";

const VER = "?v=587";
let DATA = null;
const txt = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim();
const num = (n) => arNum(Number(n || 0));
const bdi = (t, st) => el("bdi", { dir: "auto", class: "bidi", style: st || null }, t);

const toLatin = (s) => String(s == null ? "" : s).replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x0660)).replace(/[\u06F0-\u06F9]/g, (c) => String(c.charCodeAt(0) - 0x06F0));

function parseRange(value) {
  const s = toLatin(value).replace(/[–—−]/g, "-");
  const m = s.match(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/);
  if (m) return { min: parseFloat(m[1]), max: parseFloat(m[2]), single: false };
  const one = s.match(/(\d+(?:\.\d+)?)/);
  if (one) return { min: parseFloat(one[1]), max: parseFloat(one[1]), single: true };
  return null;
}

async function load() {
  if (DATA) return DATA;
  const r = await fetch("../seed/diag/measurements_index.json" + VER).catch(() => null);
  DATA = r && r.ok ? await r.json() : null;
  return DATA;
}

function rowOf(m) {
  const bits = [m.brand, m.device, m.component].map(txt).filter(Boolean);
  return bits.join(" · ");
}

export async function renderCalc(indexArg) {
  const page = el("div", { class: "page" }, loadingState());
  const d = await load();
  if (!d || !Array.isArray(d.rows)) return el("div", { class: "page" }, appbar("حاسبة القياس", null, { hideBack: true, account: true }), emptyState("فهرس المقايسات مش محمّل."));

  const rows = d.rows;
  const idx = Number(indexArg);
  const picked = Number.isFinite(idx) && rows[idx] ? idx : -1;

  const nodes = [];
  nodes.push(el("h2", { class: "title", style: "margin-bottom:4px" }, "حاسبة القياس"));
  nodes.push(el("div", { class: "t-meta", style: "color:var(--mut);margin-bottom:10px" },
    bdi(num(rows.length) + " قياس مسجل — اختار القياس، اكتب قراءتك، وشوف هي في النطاق ولا لأ")));

  if (picked < 0) {
    const list = el("div", {});
    const draw = (q) => {
      const s = txt(q);
      const hits = s ? rows.map((m, i) => [m, i]).filter(([m]) => rowOf(m).indexOf(s) >= 0 || txt(m.condition).indexOf(s) >= 0) : rows.map((m, i) => [m, i]);
      if (!hits.length) { list.replaceChildren(emptyState("مفيش قياس مطابق.")); return; }
      const out = [];
      for (const [m, i] of hits.slice(0, 200)) {
        const top = el("div", { class: "row between", style: "gap:8px;align-items:flex-start" },
          bdi(txt(m.component) || "مكوّن", "font-weight:600"),
          el("span", { class: "pill q-man" }, bdi(txt(m.value).slice(0, 22))));
        const card = el("div", { class: "card tap", style: "padding:9px 12px;margin-bottom:5px", onclick: () => { location.hash = "#/calc/" + i; } }, top);
        card.appendChild(el("div", { class: "t-meta", style: "color:var(--mut);margin-top:3px" }, bdi([m.brand, m.device].filter(Boolean).join(" · "))));
        out.push(card);
      }
      list.replaceChildren.apply(list, out);
    };
    const input = el("input", { type: "search", placeholder: "دوّر بمكوّن أو ماركة أو جهاز…", style: "margin-bottom:10px", oninput: (e) => draw(e.target.value) });
    draw("");
    nodes.push(input);
    nodes.push(list);
    page.replaceChildren.apply(page, nodes);
    return page;
  }

  /* قياس واحد + إدخال القراءة */
  const m = rows[picked];
  nodes.push(el("button", { class: "back", onclick: () => { location.hash = "#/calc"; } }, "→ كل القياسات"));
  nodes.push(el("h2", { class: "title", style: "margin:10px 0 2px;font-size:16px" }, bdi(txt(m.component) || "مكوّن")));
  nodes.push(el("div", { class: "t-meta", style: "color:var(--mut);margin-bottom:10px" }, bdi([m.brand, m.device, m.model].map(txt).filter(Boolean).join(" · "))));

  const expected = el("div", { class: "card", style: "padding:12px;margin-bottom:8px" });
  expected.appendChild(el("div", { class: "t-meta", style: "color:var(--mut);margin-bottom:4px" }, bdi("القيمة المسجلة")));
  expected.appendChild(el("div", { style: "font-weight:700;font-size:15px;line-height:1.7" }, bdi(txt(m.value) + (m.unit ? " " + txt(m.unit) : ""))));
  if (m.condition) expected.appendChild(el("div", { class: "t-meta", style: "color:var(--mut);margin-top:4px" }, bdi(txt(m.condition))));
  nodes.push(expected);

  if (m.method) {
    const how = el("div", { class: "card", style: "padding:12px;margin-bottom:8px" });
    how.appendChild(el("div", { class: "t-meta", style: "color:var(--mut);margin-bottom:4px" }, bdi("طريقة القياس")));
    how.appendChild(el("div", {}, bdi(txt(m.method))));
    nodes.push(how);
  }

  const range = parseRange(m.value);
  const input = el("input", { type: "number", inputmode: "decimal", step: "any", placeholder: "اكتب قراءتك (بنفس الوحدة)", style: "margin-bottom:8px" });
  const verdict = el("div", {});
  const run = () => {
    const raw = toLatin(input.value).replace(",", ".").trim();
    if (!raw) { verdict.replaceChildren(); return; }
    const v = parseFloat(raw);
    if (!Number.isFinite(v)) { verdict.replaceChildren(emptyState("اكتب رقم صحيح.")); return; }
    const box = el("div", { class: "card", style: "padding:12px" });
    if (!range) {
      box.appendChild(el("div", { style: "font-weight:700" }, bdi("القيمة المسجلة نص — مش نطاق رقمي، فمفيش مقارنة تلقائية.")));
      box.appendChild(el("div", { class: "t-meta", style: "color:var(--mut);margin-top:4px" }, bdi("راجع القيمة المسجلة فوق وطريقة القياس.")));
      verdict.replaceChildren(box);
      return;
    }
    const inRange = v >= range.min && v <= range.max;
    let title = "";
    if (inRange) title = "قراءتك داخل النطاق المسجل";
    else if (v < range.min) title = "قراءتك أقل من النطاق المسجل";
    else title = "قراءتك أعلى من النطاق المسجل";
    const head = el("div", { style: "font-weight:700;font-size:15px" }, bdi(title));
    box.appendChild(head);
    const basis = range.single ? ("القيمة المسجلة: " + toLatin(String(range.min))) : ("النطاق المسجل: " + toLatin(String(range.min)) + " – " + toLatin(String(range.max)));
    box.appendChild(el("div", { class: "t-meta", style: "color:var(--mut);margin-top:4px" }, bdi(basis + (m.unit ? " " + txt(m.unit) : ""))));
    box.appendChild(el("div", { class: "t-meta", style: "color:var(--mut);margin-top:4px" }, bdi("قراءتك: " + toLatin(String(v)) + (m.unit ? " " + txt(m.unit) : ""))));
    verdict.replaceChildren(box);
  };
  input.addEventListener("input", run);
  nodes.push(input);
  nodes.push(el("div", { class: "t-meta", style: "color:var(--mut);margin-bottom:8px" },
    bdi("اكتب الرقم بنفس الوحدة اللي فوق. الحاسبة بتقارن وتقول في النطاق ولا لأ — مفيش حكم على القطعة.")));
  nodes.push(verdict);

  page.replaceChildren.apply(page, nodes);
  return page;
}
