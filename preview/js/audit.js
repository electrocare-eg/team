import { db, collection, getDocs, query, orderBy, limit } from "./fb.js?v=554";
import { el, fmtDateTime, toDate, emptyState, loadingState } from "./ui.js?v=554";
import { can } from "./store.js?v=554";
import { dayGet } from "./cache.js?v=554";

/* معرّفات المستندات الداخلية ممنوع تظهر في الواجهة — بنستبدلها بكلمة مفهومة */
const looksId = (t) => {
  const x = String(t || "").trim();
  if (!x) return false;
  if (/^[A-Za-z0-9]{15,}$/.test(x)) return true;
  if (/^[a-z_]+\/[A-Za-z0-9]{8,}$/.test(x)) return true;
  return false;
};
const safeText = (t) => (looksId(t) ? "مستند" : String(t || "").trim());

export async function renderAudit(ME) {
  const page = el("div", { class: "page" }, loadingState());
  if (!can(ME, "audit.read") && ME.role !== "admin") {
    page.replaceChildren(emptyState("سجل النشاط للمدير بس."));
    return page;
  }
  const rows = await dayGet("activity_logs", async () => {
    const res = await getDocs(query(collection(db, "activity_logs"), orderBy("createdAt", "desc"), limit(200))).catch(() => ({ docs: [] }));
    /* الوقت بيتحوّل لأرقام قبل ما يدخل الكاش — الكاش JSON وبيفقد شكل الـ Timestamp */
    return res.docs.map((d) => {
      const o = { id: d.id, ...d.data() };
      const t = toDate(o.createdAt);
      o.createdAt = t ? t.getTime() : null;
      return o;
    });
  });
  const PAGE = 20;
  let shown = PAGE;
  const list = el("div", {});
  const more = el("button", { class: "btn ghost", style: "width:100%;margin-top:12px" }, "عرض المزيد");
  const draw = () => {
    list.replaceChildren(...(rows.length ? rows.slice(0, shown).map((r) => el("div", { class: "card" },
      el("div", { class: "row between" },
        el("div", {}, el("h3", {}, r.action || "—"), el("div", { class: "muted" }, [(r.userName || ""), safeText(r.target)].filter(Boolean).join(" · "))),
        el("span", { class: "tiny" }, fmtDateTime(r.createdAt))),
      r.changes && r.changes.length
        ? el("div", { class: "tiny", style: "margin-top:6px" }, r.changes.map((c) => `${c.field}: ${safeText(c.from) || "—"} ← ${safeText(c.to) || "—"}`).join(" · "))
        : (r.details ? el("div", { class: "tiny", style: "margin-top:6px" }, r.details) : null)
    )) : [emptyState("مفيش عمليات مسجلة.")]));
    more.style.display = shown < rows.length ? "" : "none";
  };
  more.addEventListener("click", () => { shown += PAGE; draw(); });
  draw();
  page.replaceChildren(
    el("h2", { class: "title" }, "سجل النشاط"),
    el("div", { class: "subtitle" }, "كل عملية حساسة: مين عملها، إيه، القديم والجديد، وامتى."),
    list, more
  );
  return page;
}
