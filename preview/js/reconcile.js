/* مطابقة المخزون — للمدير بس. مفيش أي كتابة ولا تعديل:
   بتقارن العدّ اللحظي (getCountFromServer) بمسح كامل للأصناف، وبتطلع الفرق لو فيه.
   «نافد» بيتحسب هنا من حركات المخزون، لأنه مش ممكن بالعدّ. */
import { db, collection, getDocs, query, limit, where, getCountFromServer } from "./fb.js?v=prev18";
import { el, arNum, loadingState, fmtDateTime, emptyState } from "./ui.js?v=prev18";

let LAST = null;

const reorderOf = (p) => (p.reorder !== null && p.reorder !== undefined && p.reorder !== "") ? p.reorder : p.reorderPoint;

async function runCheck() {
  const P = () => collection(db, "parts");
  const one = (q) => getCountFromServer(q).then((s) => s.data().count).catch(() => null);
  const [cTotal, cZero, cPositive] = await Promise.all([one(query(P())), one(query(P(), where("qty", "==", 0))), one(query(P(), where("qty", ">", 0)))]);

  const partsRes = await getDocs(query(P(), limit(2000)));
  const parts = partsRes.docs.map((d) => ({ id: d.id, ...d.data() }));
  const movesRes = await getDocs(query(collection(db, "inventory_movements"), limit(5000))).catch(() => ({ docs: [] }));
  const moves = movesRes.docs.map((d) => d.data() || {});

  const hadStock = new Set();
  for (const m of moves) {
    if (Number(m.beforeQty) > 0 && m.partId) hadStock.add(m.partId);
    if (Number(m.afterQty) > 0 && m.partId) hadStock.add(m.partId);
  }

  let notCounted = 0, zero = 0, depleted = 0, below = 0, positive = 0, negative = 0;
  for (const p of parts) {
    const v = p.qty;
    if (v === null || v === undefined || v === "") { notCounted++; continue; }
    const n = Number(v);
    if (!Number.isFinite(n)) { notCounted++; continue; }
    if (n < 0) { negative++; continue; }
    if (n === 0) { if (hadStock.has(p.id)) depleted++; else zero++; continue; }
    const r = reorderOf(p);
    const hasR = !(r === null || r === undefined || r === "");
    if (hasR && n <= Number(r)) { below++; continue; }
    positive++;
  }

  return {
    at: Date.now(),
    counts: { total: cTotal, zero: cZero, positive: cPositive },
    scan: { total: parts.length, zero, positive, notCounted, below, depleted, negative },
    reads: 3 + parts.length + Math.max(1, moves.length),
  };
}

const cell = (v) => el("td", { style: "padding:8px 6px;font-size:13px;text-align:center" }, v === null || v === undefined ? "—" : arNum(v));

function row(label, fromCount, fromScan, note) {
  const diff = (typeof fromCount === "number" && typeof fromScan === "number") ? fromScan - fromCount : null;
  const tone = diff === null ? "#0f2233" : (diff === 0 ? "#0f7a5a" : "#b13232");
  return el("tr", {},
    el("td", { style: "padding:8px 6px;font-size:13px" }, label),
    cell(fromCount), cell(fromScan),
    el("td", { style: "padding:8px 6px;font-size:13px;text-align:center;font-weight:700;color:" + tone }, diff === null ? "مش قابل للعدّ" : (diff === 0 ? "مطابق" : arNum(diff))),
    el("td", { style: "padding:8px 6px;font-size:12px;color:var(--mut)" }, note || ""));
}

export async function renderReconcile(ME) {
  const page = el("div", { class: "page" });
  if (ME.role !== "admin") { page.replaceChildren(emptyState("المطابقة للمدير بس.")); return page; }

  const draw = (res, busy) => {
    const body = el("div", {});
    body.append(el("div", { class: "card", style: "background:#F4F7FA" },
      el("h3", {}, "مطابقة المخزون"),
      el("div", { class: "tiny", style: "margin-top:4px" },
        "مقارنة بين العدّ اللحظي ومسح كامل للأصناف. مفيش أي تعديل بيتم من الشاشة دي.")));

    if (!res) {
      body.append(el("div", { class: "t-meta", style: "margin:12px 0;color:var(--mut)" }, busy ? "بيتفحص…" : "لسه ما اتفحصش."));
      body.append(el("button", { class: "btn primary block", onclick: () => start() }, "ابدأ الفحص"));
      page.replaceChildren(body);
      return;
    }

    body.append(el("div", { class: "t-meta", style: "margin:8px 0;color:var(--mut)" },
      "آخر فحص " + fmtDateTime(new Date(res.at)) + " · الفحص قرا " + arNum(res.reads) + " مستند — مرة واحدة لما المدير يطلبها"));

    body.append(el("table", { style: "width:100%;border-collapse:collapse;margin-top:6px" },
      el("thead", {}, el("tr", {},
        el("th", { style: "font-size:12px;text-align:right;padding:6px" }, "البند"),
        el("th", { style: "font-size:12px;padding:6px" }, "من العدّ"),
        el("th", { style: "font-size:12px;padding:6px" }, "من المسح"),
        el("th", { style: "font-size:12px;padding:6px" }, "الفرق"),
        el("th", { style: "font-size:12px;text-align:right;padding:6px" }, "ملاحظة"))),
      el("tbody", {},
        row("إجمالي الأصناف", res.counts.total, res.scan.total),
        row("متسجل صفر", res.counts.zero, res.scan.zero, "اللي كان له رصيد وخلص بيتحسب «نافد» تحت"),
        row("متاح (أكبر من صفر)", res.counts.positive, res.scan.positive + res.scan.below, "المسح بيقسّم المتاح لكامل وتحت الحد"),
        row("تحت الحد الأدنى", null, res.scan.below, "محتاج مقارنة حقلين — العدّ مش بيعمله"),
        row("نافد (كان له رصيد وخلص)", null, res.scan.depleted, "من حركات المخزون"),
        row("من غير كمية مسجلة", null, res.scan.notCounted, "الغياب مش صفر"),
        row("كمية سالبة", null, res.scan.negative, "لازم تتصلح من شاشة الصنف"))));

    body.append(el("div", { class: "t-meta", style: "margin:12px 0;color:var(--mut)" },
      "لو الفرق مش صفر في الصفوف اللي فوق: يا إما العدّ لسه بيحدّث، يا إما فيه مستند ناقص حقل الكمية. الأرقام مش بتتصحح تلقائيًا — القرار للمدير."));

    body.append(el("button", { class: "btn ghost block", style: "margin-top:8px", onclick: () => start() }, "إعادة الفحص"));
    page.replaceChildren(body);
  };

  const start = async () => {
    draw(null, true);
    try { LAST = await runCheck(); draw(LAST, false); }
    catch (e) { page.replaceChildren(el("div", { class: "card", style: "border-color:#f0d0d0;background:#fdf6f6" }, el("div", { class: "t-meta", style: "color:#8a2b2b" }, "مش قادر أكمّل الفحص دلوقتي. جرّب تاني."))); }
  };

  draw(LAST, false);
  return page;
}
