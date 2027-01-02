/* الموسوعة الفنية جوه التطبيق — ماركة ← موديل ← كل حاجة الموديل.
   المصدر: app/index.json (فهرس الماركات) + app/brand_*.json (موديلات كل ماركة).
   الملفات كبيرة، فبتحمّل عند الفتح بس، ومفيش أي قيمة بتتألف هنا: اللي مش موجود بيقول «مش مسجل». */
import { el, arNum, loadingState, emptyState, appbar } from "./ui.js?v=572";

let IDX = null;
const FILES = new Map();

const txt = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim();
const num = (n) => arNum(Number(n || 0));

async function index() {
  if (IDX) return IDX;
  const r = await fetch("./app/index.json?v=572");
  IDX = r.ok ? await r.json() : null;
  return IDX;
}

async function brandFile(file) {
  if (FILES.has(file)) return FILES.get(file);
  const p = fetch("./app/" + file + "?v=572").then((r) => (r.ok ? r.json() : null)).catch(() => null);
  FILES.set(file, p);
  return p;
}

function brandMeta(name) {
  const list = (IDX && IDX.brands) || [];
  const want = txt(name).toUpperCase();
  return list.find((b) => txt(b.brand).toUpperCase() === want) || null;
}

/* ---------- 1) كل الماركات اللي عندها قاعدة فنية ---------- */
export async function renderModelDb() {
  const page = el("div", { class: "page" }, loadingState());
  const d = await index();
  if (!d) return el("div", { class: "page" }, appbar("الموسوعة الفنية", null, { hideBack: true, account: true }), emptyState("فهرس الموسوعة مش محمّل."));
  const brands = [...(d.brands || [])].sort((a, b) => Number(b.models || 0) - Number(a.models || 0));
  page.replaceChildren(
    el("h2", { class: "title", style: "margin-bottom:4px" }, "الموسوعة الفنية"),
    el("div", { class: "t-meta", style: "margin-bottom:10px;color:var(--mut)" },
      el("bdi", { dir: "auto", class: "bidi" }, num(d.totals && d.totals.models_total) + " موديل في " + num(brands.length) + " ماركة · " + num(d.totals && d.totals.specs) + " معلومة مسجلة")),
    ...brands.map((b) => el("div", { class: "card tap", style: "padding:10px 12px;margin-bottom:6px", onclick: () => { location.hash = "#/model/" + encodeURIComponent(b.brand); } },
      el("div", { class: "row between" },
        el("bdi", { dir: "auto", class: "bidi", style: "font-weight:700" }, b.brand_ar || b.brand),
        el("span", { class: "pill q-man" }, el("bdi", { dir: "auto", class: "bidi" }, num(b.models) + " موديل"))),
      el("div", { class: "t-meta", style: "margin-top:4px;color:var(--mut)" },
        el("bdi", { dir: "auto", class: "bidi" }, num(b.official) + " معلومة مسجلة" + (Number(b.models_all || 0) > Number(b.models || 0) ? " · " + num(b.models_all) + " كود في الوثائق" : ""))))
  );
  return page;
}

/* ---------- 2) موديلات ماركة ---------- */
export async function renderBrandModels(name) {
  const page = el("div", { class: "page" }, loadingState());
  const d = await index();
  if (!d) return el("div", { class: "page" }, emptyState("فهرس الموسوعة مش محمّل."));
  const meta = brandMeta(name);
  if (!meta) return el("div", { class: "page" },
    appbar("ماركة", null, { hideAccount: true }),
    emptyState("الماركة دي مش موجودة في الموسوعة الفنية."),
    el("button", { class: "btn ghost block", onclick: () => { location.hash = "#/model"; } }, "→ كل الماركات"));

  const data = await brandFile(meta.file);
  const models = ((data && data.models) || []).slice().sort((a, b) => String(a.code).localeCompare(String(b.code)));
  const list = el("div", {});
  const draw = (q) => {
    const s = txt(q).toLowerCase();
    const rows = s ? models.filter((m) => txt(m.code).toLowerCase().indexOf(s) >= 0) : models;
    list.replaceChildren(...(rows.length ? rows.slice(0, 400).map((m) => el("div", { class: "card tap", style: "padding:10px 12px;margin-bottom:6px", onclick: () => { location.hash = "#/model/" + encodeURIComponent(meta.brand) + "/" + encodeURIComponent(m.code); } },
      el("div", { class: "row between" },
        el("bdi", { dir: "auto", class: "bidi", style: "font-weight:700;direction:ltr" }, m.code),
        el("span", { class: "pill q-man" }, el("bdi", { dir: "auto", class: "bidi" }, num((m.components || []).length) + " مكوّن"))),
      el("div", { class: "t-meta", style: "margin-top:4px;color:var(--mut)" },
        el("bdi", { dir: "auto", class: "bidi" }, txt(m.category) || "غير محدد"))))
      : [emptyState("مفيش موديل بالكود ده")]));
  };
  const input = el("input", { type: "search", placeholder: "اكتب كود الموديل…", style: "margin-bottom:10px", oninput: (e) => draw(e.target.value) });
  draw("");
  page.replaceChildren(
    el("button", { class: "back", onclick: () => { location.hash = "#/model"; } }, "→ كل الماركات"),
    el("h2", { class: "title", style: "margin:10px 0 4px" }, meta.brand_ar || meta.brand),
    el("div", { class: "t-meta", style: "margin-bottom:10px;color:var(--mut)" },
      el("bdi", { dir: "auto", class: "bidi" }, num(models.length) + " موديل مسجل")),
    input,
    list
  );
  return page;
}

/* ---------- 3) موديل واحد: كل اللي عليه ---------- */
export async function renderModelPage(name, code) {
  const page = el("div", { class: "page" }, loadingState());
  const d = await index();
  if (!d) return el("div", { class: "page" }, emptyState("فهرس الموسوعة مش محمّل."));
  const meta = brandMeta(name);
  if (!meta) return el("div", { class: "page" }, emptyState("الماركة مش موجودة."));
  const data = await brandFile(meta.file);
  const m = ((data && data.models) || []).find((x) => txt(x.code) === txt(code));
  if (!m) return el("div", { class: "page" },
    appbar("موديل", null, { hideAccount: true }),
    emptyState("الموديل ده مش مسجل في الموسوعة."),
    el("button", { class: "btn ghost block", onclick: () => { location.hash = "#/model/" + encodeURIComponent(meta.brand); } }, "→ موديلات " + meta.brand));

  /* المواصفات مجمّعة على المكوّن */
  const comps = (m.components || []).filter((c) => c.specs && c.specs.length);
  const specBlocks = comps.map((c) => el("div", { class: "card", style: "padding:10px 12px;margin-bottom:6px" },
    el("div", { style: "font-weight:700;margin-bottom:6px" }, el("bdi", { dir: "auto", class: "bidi" }, c.label || c.raw || "مكوّن")),
    ...c.specs.slice(0, 40).map((sp) => el("div", { style: "padding:5px 0;border-top:1px solid var(--line)" },
      el("div", { class: "row between", style: "gap:8px;align-items:flex-start" },
        el("bdi", { dir: "auto", class: "bidi", style: "font-weight:600" }, sp.value || "—"),
        sp.voltage ? el("bdi", { dir: "ltr", class: "bidi", style: "color:var(--mut);font-size:12px" }, sp.voltage) : null),
      sp.sentence ? el("div", { class: "t-meta", style: "color:var(--mut);margin-top:3px" }, el("bdi", { dir: "auto", class: "bidi" }, sp.sentence)) : null))));

  /* المكوّنات المتوقعة (لو موجودة) */
  const slots = (m.slots || []).filter((x) => x.status !== "unavailable");
  const slotBlock = slots.length ? el("div", { class: "card", style: "padding:10px 12px;margin-bottom:6px" },
    el("div", { style: "font-weight:700;margin-bottom:6px" }, el("bdi", { dir: "auto", class: "bidi" }, "المكوّنات المتوقعة (" + num(slots.length) + " من " + num((m.slots || []).length) + ")")),
    ...slots.map((x) => el("div", { class: "row between", style: "padding:5px 0;border-top:1px solid var(--line);gap:8px" },
      el("bdi", { dir: "auto", class: "bidi" }, x.label_ar || x.std_key || ""),
      el("span", { class: "t-meta", style: "color:var(--mut);font-size:12px" }, el("bdi", { dir: "auto", class: "bidi" }, num(x.evidence_count || 0) + " قيمة"))))) : null;

  /* أرقام القطع */
  const parts = (m.parts || []).slice(0, 60);
  const partsBlock = el("div", { class: "card", style: "padding:10px 12px;margin-bottom:6px" },
    el("div", { style: "font-weight:700;margin-bottom:6px" }, el("bdi", { dir: "auto", class: "bidi" }, "أرقام القطع (" + num((m.parts || []).length) + ")")),
    ...(parts.length ? parts.map((p) => el("div", { style: "padding:5px 0;border-top:1px solid var(--line)" },
      el("div", { class: "row between", style: "gap:8px;align-items:flex-start" },
        el("bdi", { dir: "ltr", class: "bidi", style: "font-weight:600" }, p.part_number || "—"),
        el("span", { class: "t-meta", style: "color:var(--mut);font-size:12px" }, el("bdi", { dir: "auto", class: "bidi" }, p.component || ""))),
      p.desc ? el("div", { class: "t-meta", style: "color:var(--mut);margin-top:3px;direction:ltr;text-align:right;unicode-bidi:plaintext" }, p.desc) : null))
      : [el("div", { class: "t-meta", style: "color:var(--mut)" }, "مفيش أرقام قطع مسجلة لهذا الموديل لسه.")]));

  /* أكواد الأعطال */
  const fcs = (m.fault_codes || []);
  const fcBlock = el("div", { class: "card", style: "padding:10px 12px;margin-bottom:6px" },
    el("div", { style: "font-weight:700;margin-bottom:6px" }, el("bdi", { dir: "auto", class: "bidi" }, "أكواد الأعطال (" + num(fcs.length) + ")")),
    ...(fcs.length ? fcs.map((f) => el("div", { style: "padding:5px 0;border-top:1px solid var(--line)" },
      el("div", { class: "row between", style: "gap:8px;align-items:flex-start" },
        el("bdi", { dir: "ltr", class: "bidi", style: "font-weight:700" }, f.code || "—"),
        el("bdi", { dir: "auto", class: "bidi", style: "flex:1;text-align:right" }, f.meaning_ar || "غير مسجل")),
      f.how_to_exit ? el("div", { class: "t-meta", style: "color:var(--mut);margin-top:3px" }, el("bdi", { dir: "auto", class: "bidi" }, String(f.how_to_exit).slice(0, 220))) : null))
      : [el("div", { class: "t-meta", style: "color:var(--mut)" }, "مفيش أكواد أعطال مسجلة لهذا الموديل لسه.")]));

  page.replaceChildren(
    el("button", { class: "back", onclick: () => { location.hash = "#/model/" + encodeURIComponent(meta.brand); } }, "→ موديلات " + meta.brand),
    el("h2", { class: "title", style: "margin:10px 0 2px;direction:ltr;text-align:right;unicode-bidi:plaintext" }, m.code),
    el("div", { class: "t-meta", style: "margin-bottom:10px;color:var(--mut)" },
      el("bdi", { dir: "auto", class: "bidi" }, [meta.brand_ar || meta.brand, txt(m.category) || "غير محدد", m.kind === "exact" ? "موديل محدد" : m.kind === "family" ? "عائلة/سلسلة" : "مستوى وثيقة"].join(" · "))),
    el("div", { class: "t-section" }, "المواصفات"),
    ...(specBlocks.length ? specBlocks : [el("div", { class: "card", style: "padding:10px 12px;margin-bottom:6px;color:var(--mut)" }, "مفيش مواصفات مسجلة لهذا الموديل لسه.")]),
    slotBlock,
    el("div", { class: "t-section" }, "القطع والأعطال"),
    partsBlock,
    fcBlock,
    el("button", { class: "btn ghost block", style: "margin-top:8px", onclick: () => { location.hash = "#/brands/" + encodeURIComponent(meta.brand); } }, "افتح ماركة " + meta.brand + " في التطبيق")
  );
  return page;
}
