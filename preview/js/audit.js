  const rows = await sessionGet("activity_logs", async () => {
    const res = await getDocs(query(collection(db, "activity_logs"), orderBy("createdAt", "desc"), limit(200))).catch(() => ({ docs: [] }));
    return res.docs.map((d) => ({ id: d.id, ...d.data() }));
  });
  const PAGE = 20;
  let shown = PAGE;
  const list = el("div", {});
  const more = el("button", { class: "btn ghost", style: "width:100%;margin-top:12px" }, "عرض المزيد");
  const draw = () => {
    list.replaceChildren(...(rows.length ? rows.slice(0, shown).map((r) => el("div", { class: "card" },
      el("div", { class: "row between" },
        el("div", {}, el("h3", {}, r.action || "—"), el("div", { class: "muted" }, (r.userName || "") + " · " + (r.target || ""))),
        el("span", { class: "tiny" }, fmtDateTime(r.createdAt))),
      r.changes && r.changes.length
        ? el("div", { class: "tiny", style: "margin-top:6px" }, r.changes.map((c) => `${c.field}: ${c.from} ← ${c.to}`).join(" · "))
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
import { db, collection, getDocs, query, orderBy, limit } from "./fb.js?v=prev5";
import { el, fmtDateTime, emptyState, loadingState } from "./ui.js?v=prev5";
import { can } from "./store.js?v=prev5";
import { sessionGet } from "./cache.js?v=prev5";

export async function renderAudit(ME) {
  const page = el("div", { class: "page" }, loadingState());
  if (!can(ME, "audit.read") && ME.role !== "admin") {
    page.replaceChildren(emptyState("سجل النشاط للمدير بس."));
    return page;
  }
  const res = await getDocs(query(collection(db, "activity_logs"), orderBy("createdAt", "desc"), limit(200))).catch(() => ({ docs: [] }));
  const rows = res.docs.map((d) => ({ id: d.id, ...d.data() }));
  page.replaceChildren(
    el("h2", { class: "title" }, "سجل النشاط"),
    el("div", { class: "subtitle" }, "كل عملية حساسة: مين عملها، إيه، القديم والجديد، وامتى."),
    ...(rows.length ? rows.map((r) => el("div", { class: "card" },
      el("div", { class: "row between" },
        el("div", {}, el("h3", {}, r.action || "—"), el("div", { class: "muted" }, (r.userName || "") + " · " + (r.target || ""))),
        el("span", { class: "tiny" }, fmtDateTime(r.createdAt))),
      r.changes && r.changes.length
        ? el("div", { class: "tiny", style: "margin-top:6px" }, r.changes.map((c) => `${c.field}: ${c.from} ← ${c.to}`).join(" · "))
        : (r.details ? el("div", { class: "tiny", style: "margin-top:6px" }, r.details) : null)
    )) : [emptyState("مفيش عمليات مسجلة.")])
  );
  return page;
}
