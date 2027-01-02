/* الموسوعة الفنية جوه التطبيق — ماركة ← موديل ← كل حاجة الموديل.
   المصدر: app/index.json (فهرس الماركات) + app/brand_*.json (موديلات كل ماركة).
   الملفات كبيرة، فبتحمّل عند الفتح بس، ومفيش أي قيمة بتتألف هنا: اللي مش موجود بيقول «مش مسجل». */
import { el, arNum, loadingState, emptyState, appbar } from "./ui.js?v=582";

let IDX = null;
const FILES = new Map();

const txt = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim();
const num = (n) => arNum(Number(n || 0));
const meta = (t) => el("div", { class: "t-meta", style: "color:var(--mut)" }, el("bdi", { dir: "auto", class: "bidi" }, t));
const bdi = (t, st) => el("bdi", { dir: "auto", class: "bidi", style: st || null }, t);

async function index() {
  if (IDX) return IDX;
  const r = await fetch("./app/index.json?v=582");
  IDX = r.ok ? await r.json() : null;
  return IDX;
}

async function brandFile(file) {
  if (FILES.has(file)) return FILES.get(file);
  const p = fetch("./app/" + file + "?v=582").then((r) => (r.ok ? r.json() : null)).catch(() => null);
  FILES.set(file, p);
  return p;
}

function brandMeta(name) {
  const list = (IDX && IDX.brands) || [];
  const want = txt(name).toUpperCase();
  let found = null;
  for (const b of list) { if (txt(b.brand).toUpperCase() === want) { found = b; break; } }
  return found;
}

function brandRow(b) {
  const go = () => { location.hash = "#/model/" + encodeURIComponent(b.brand); };
  const top = el("div", { class: "row between" }, bdi(b.brand_ar || b.brand, "font-weight:700"),
    el("span", { class: "pill q-man" }, bdi(num(b.models) + " موديل")));
  const extra = Number(b.models_all || 0) > Number(b.models || 0) ? " · " + num(b.models_all) + " كود في الوثائق" : "";
  const sub = meta(num(b.official) + " معلومة مسجلة" + extra);
  sub.style.marginTop = "4px";
  return el("div", { class: "card tap", style: "padding:10px 12px;margin-bottom:6px", onclick: go }, top, sub);
}

/* ---------- 1) كل الماركات اللي عندها قاعدة فنية ---------- */
export async function renderModelDb() {
  const page = el("div", { class: "page" }, loadingState());
  const d = await index();
  if (!d) return el("div", { class: "page" }, appbar("الموسوعة الفنية", null, { hideBack: true, account: true }), emptyState("فهرس الموسوعة مش محمّل."));
  const brands = (d.brands || []).slice().sort((a, b) => Number(b.models || 0) - Number(a.models || 0));
  const t = d.totals || {};
  const nodes = [];
  nodes.push(el("h2", { class: "title", style: "margin-bottom:4px" }, "الموسوعة الفنية"));
  nodes.push(meta(num(t.models_total) + " موديل في " + num(brands.length) + " ماركة · " + num(t.specs) + " معلومة مسجلة"));
  nodes.push(el("div", { style: "height:8px" }));
  for (const b of brands) nodes.push(brandRow(b));
  page.replaceChildren.apply(page, nodes);
  return page;
}

/* ---------- 2) موديلات ماركة ---------- */
function modelRow(m, brand) {
  const go = () => { location.hash = "#/model/" + encodeURIComponent(brand) + "/" + encodeURIComponent(m.code); };
  const top = el("div", { class: "row between" },
    el("bdi", { dir: "ltr", class: "bidi", style: "font-weight:700" }, m.code),
    el("span", { class: "pill q-man" }, bdi(num((m.components || []).length) + " مكوّن")));
  const sub = meta(txt(m.category) || "غير محدد");
  sub.style.marginTop = "4px";
  return el("div", { class: "card tap", style: "padding:10px 12px;margin-bottom:6px", onclick: go }, top, sub);
}

export async function renderBrandModels(name) {
  const page = el("div", { class: "page" }, loadingState());
  const d = await index();
  if (!d) return el("div", { class: "page" }, emptyState("فهرس الموسوعة مش محمّل."));
  const bm = brandMeta(name);
  if (!bm) {
    return el("div", { class: "page" },
      appbar("ماركة", null, { hideAccount: true }),
      emptyState("الماركة دي مش موجودة في الموسوعة الفنية."),
      el("button", { class: "btn ghost block", onclick: () => { location.hash = "#/model"; } }, "→ كل الماركات"));
  }
  const data = await brandFile(bm.file);
  const models = ((data && data.models) || []).slice().sort((a, b) => String(a.code).localeCompare(String(b.code)));
  const list = el("div", {});
  const draw = (q) => {
    const s = txt(q).toLowerCase();
    const rows = s ? models.filter((m) => txt(m.code).toLowerCase().indexOf(s) >= 0) : models;
    if (!rows.length) { list.replaceChildren(emptyState("مفيش موديل بالكود ده")); return; }
    const nodes = [];
    for (const m of rows.slice(0, 400)) nodes.push(modelRow(m, bm.brand));
    list.replaceChildren.apply(list, nodes);
  };
  draw("");
  const input = el("input", { type: "search", placeholder: "اكتب كود الموديل…", style: "margin-bottom:10px", oninput: (e) => draw(e.target.value) });
  page.replaceChildren(
    el("button", { class: "back", onclick: () => { location.hash = "#/model"; } }, "→ كل الماركات"),
    el("h2", { class: "title", style: "margin:10px 0 4px" }, bm.brand_ar || bm.brand),
    meta(num(models.length) + " موديل مسجل"),
    el("div", { style: "height:8px" }),
    input,
    list
  );
  return page;
}

/* ---------- 3) موديل واحد: كل اللي عليه ---------- */
function specCard(c) {
  const head = el("div", { style: "font-weight:700;margin-bottom:6px" }, bdi(c.label || c.raw || "مكوّن"));
  const nodes = [head];
  for (const sp of (c.specs || []).slice(0, 40)) {
    const row = el("div", { style: "padding:5px 0;border-top:1px solid var(--line)" });
    const top = el("div", { class: "row between", style: "gap:8px;align-items:flex-start" },
      bdi(sp.value || "—", "font-weight:600"),
      sp.voltage ? el("bdi", { dir: "ltr", class: "bidi", style: "color:var(--mut);font-size:12px" }, sp.voltage) : null);
    row.appendChild(top);
    if (sp.sentence) row.appendChild(meta(sp.sentence));
    nodes.push(row);
  }
  return el("div", { class: "card", style: "padding:10px 12px;margin-bottom:6px" }, nodes);
}

function sectionCard(title, rows, emptyText) {
  const head = el("div", { style: "font-weight:700;margin-bottom:6px" }, bdi(title));
  if (!rows.length) return el("div", { class: "card", style: "padding:10px 12px;margin-bottom:6px" }, head, meta(emptyText));
  return el("div", { class: "card", style: "padding:10px 12px;margin-bottom:6px" }, head, rows);
}

function slotRow(x) {
  const left = bdi(x.label_ar || x.std_key || "");
  const right = el("span", { class: "t-meta", style: "color:var(--mut);font-size:12px" }, bdi(num(x.evidence_count || 0) + " قيمة"));
  return el("div", { class: "row between", style: "padding:5px 0;border-top:1px solid var(--line);gap:8px" }, left, right);
}

function partRow(p) {
  const top = el("div", { class: "row between", style: "gap:8px;align-items:flex-start" },
    el("bdi", { dir: "ltr", class: "bidi", style: "font-weight:600" }, p.part_number || "—"),
    el("span", { class: "t-meta", style: "color:var(--mut);font-size:12px" }, bdi(p.component || "")));
  const row = el("div", { style: "padding:5px 0;border-top:1px solid var(--line)" }, top);
  if (p.desc) row.appendChild(el("div", { class: "t-meta", style: "color:var(--mut);margin-top:3px;direction:ltr;text-align:right;unicode-bidi:plaintext" }, p.desc));
  return row;
}

function codeRow(f) {
  const top = el("div", { class: "row between", style: "gap:8px;align-items:flex-start" },
    el("bdi", { dir: "ltr", class: "bidi", style: "font-weight:700" }, f.code || "—"),
    bdi(f.meaning_ar || "غير مسجل", "flex:1;text-align:right"));
  const row = el("div", { style: "padding:5px 0;border-top:1px solid var(--line)" }, top);
  if (f.how_to_exit) row.appendChild(meta(String(f.how_to_exit).slice(0, 220)));
  return row;
}

export async function renderModelPage(name, code) {
  const page = el("div", { class: "page" }, loadingState());
  const d = await index();
  if (!d) return el("div", { class: "page" }, emptyState("فهرس الموسوعة مش محمّل."));
  const bm = brandMeta(name);
  if (!bm) return el("div", { class: "page" }, emptyState("الماركة مش موجودة."));
  const data = await brandFile(bm.file);
  let m = null;
  for (const x of ((data && data.models) || [])) { if (txt(x.code) === txt(code)) { m = x; break; } }
  if (!m) {
    return el("div", { class: "page" },
      appbar("موديل", null, { hideAccount: true }),
      emptyState("الموديل ده مش مسجل في الموسوعة."),
      el("button", { class: "btn ghost block", onclick: () => { location.hash = "#/model/" + encodeURIComponent(bm.brand); } }, "→ موديلات " + bm.brand));
  }

  const comps = (m.components || []).filter((c) => c.specs && c.specs.length);
  const specNodes = comps.length ? comps.map(specCard) : [meta("مفيش مواصفات مسجلة لهذا الموديل لسه.")];

  const slotsAll = m.slots || [];
  const slotsOn = slotsAll.filter((x) => x.status !== "unavailable");
  const slotNodes = slotsOn.length ? slotsOn.map(slotRow) : [];

  const parts = (m.parts || []).slice(0, 60);
  const partNodes = parts.length ? parts.map(partRow) : [];
  const fcs = m.fault_codes || [];
  const fcNodes = fcs.length ? fcs.map(codeRow) : [];

  const kindText = m.kind === "exact" ? "موديل محدد" : m.kind === "family" ? "عائلة/سلسلة" : "مستوى وثيقة";
  const nodes = [];
  nodes.push(el("button", { class: "back", onclick: () => { location.hash = "#/model/" + encodeURIComponent(bm.brand); } }, "→ موديلات " + bm.brand));
  nodes.push(el("h2", { class: "title", style: "margin:10px 0 2px;direction:ltr;text-align:right;unicode-bidi:plaintext" }, m.code));
  nodes.push(meta([bm.brand_ar || bm.brand, txt(m.category) || "غير محدد", kindText].join(" · ")));
  nodes.push(el("div", { class: "t-section" }, "المواصفات"));
  nodes.push.apply(nodes, specNodes);
  if (slotNodes.length) nodes.push(sectionCard("المكوّنات المتوقعة (" + num(slotNodes.length) + " من " + num(slotsAll.length) + ")", slotNodes, ""));
  nodes.push(el("div", { class: "t-section" }, "القطع والأعطال"));
  nodes.push(sectionCard("أرقام القطع (" + num((m.parts || []).length) + ")", partNodes, "مفيش أرقام قطع مسجلة لهذا الموديل لسه."));
  nodes.push(sectionCard("أكواد الأعطال (" + num(fcs.length) + ")", fcNodes, "مفيش أكواد أعطال مسجلة لهذا الموديل لسه."));
  nodes.push(el("button", { class: "btn ghost block", style: "margin-top:8px", onclick: () => { location.hash = "#/brands/" + encodeURIComponent(bm.brand); } }, "افتح ماركة " + bm.brand + " في التطبيق"));
  page.replaceChildren.apply(page, nodes);
  return page;
}
