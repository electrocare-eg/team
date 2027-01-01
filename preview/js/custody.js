import { db, collection, doc, getDoc, getDocs, addDoc, updateDoc, query, orderBy, limit, serverTimestamp } from "./fb.js?v=prev22";
import { el, toast, arNum, fmtDateTime, openSheet, emptyState, loadingState, describeReadError } from "./ui.js?v=prev22";
import { can, logActivity, listUsers, listWorkOrders } from "./store.js?v=prev22";

export const CUSTODY_TYPES = { in: "صرف للفني", use: "استهلاك", back: "إرجاع" };

export async function listCustodyMovements(max = 800) {
  const res = await getDocs(query(collection(db, "inventory_movements"), orderBy("createdAt", "desc"), limit(max)));
  return res.docs.map((d) => ({ id: d.id, ...d.data() })).filter((m) => m.techId);
}

/** رصيد العهدة لكل فني/صنف من الحركات (مفيش رصيد مخزّن، كله محسوب) */
export function custodyBalances(movs) {
  const map = {};
  for (const m of movs) {
    const key = m.techId + "|" + m.partId;
    if (!map[key]) map[key] = { techId: m.techId, techName: m.techName || "", partId: m.partId, partName: m.partName || "", qty: 0, last: m.createdAt };
    map[key].qty += Number(m.qty || 0);
    if (!map[key].last || (m.createdAt && m.createdAt.seconds > (map[key].last.seconds || 0))) map[key].last = m.createdAt;
  }
  return Object.values(map).filter((x) => Math.abs(x.qty) > 0.0001);
}

export async function recordCustodyMove({ type, tech, part, qty, workOrder, reason, user, adjustWarehouse }) {
  const amount = Number(qty);
  if (!(amount > 0)) throw new Error("الكمية لازم تكون أكبر من صفر");
  const signed = type === "use" ? -amount : (type === "back" ? -amount : amount);
  const movs = await listCustodyMovements();
  const bal = custodyBalances(movs).find((b) => b.techId === tech.id && b.partId === part.id);
  const current = bal ? bal.qty : 0;
  if (signed < 0 && current + signed < -0.0001) {
    throw new Error(`عهدة الفني من «${part.name}» ${current} بس — مش ممكن ${type === "use" ? "استهلاك" : "إرجاع"} ${amount}`);
  }
  if (type === "in" && adjustWarehouse) {
    const partSnap = await getDoc(doc(db, "parts", part.id));
    const avail = Number(partSnap.data()?.qty ?? 0);
    if (avail < amount) throw new Error(`المخزن فيه ${avail} بس من «${part.name}»`);
    await updateDoc(doc(db, "parts", part.id), { qty: avail - amount, updatedAt: serverTimestamp(), updatedBy: user?.uid || null });
  }
  if (type === "back" && adjustWarehouse) {
    const partSnap = await getDoc(doc(db, "parts", part.id));
    const avail = Number(partSnap.data()?.qty ?? 0);
    await updateDoc(doc(db, "parts", part.id), { qty: avail + amount, updatedAt: serverTimestamp(), updatedBy: user?.uid || null });
  }
  await addDoc(collection(db, "inventory_movements"), {
    type: CUSTODY_TYPES[type], kind: type,
    techId: tech.id, techName: tech.name || tech.email || "",
    partId: part.id, partName: part.name || "", serial: String(part.serial || ""),
    qty: signed, workOrderId: workOrder?.id || "", woCode: workOrder?.woCode || "",
    reason: reason || "", userId: user?.uid || null, userName: user?.name || user?.email || "",
    createdAt: serverTimestamp()
  });
  await logActivity(user, CUSTODY_TYPES[type], tech.name || tech.id, `${part.name} × ${amount}${workOrder ? " · " + workOrder.woCode : ""}`);
}

export async function renderCustody(ME) {
  const page = el("div", { class: "page" }, loadingState());
  /* قايمة فاضية ≠ ممنوع ≠ مفيش اتصال — كل واحد ليه رسالة */
  let movs = [], users = [], readErr = null;
  try {
    movs = await listCustodyMovements();
  } catch (e) {
    const d = describeReadError(e);
    console.warn("custody movements read failed:", d.log);
    readErr = d;
  }
  try {
    users = await listUsers();
  } catch (e) {
    const d = describeReadError(e);
    console.warn("custody users read failed:", d.log);
    readErr = readErr || d;
  }
  const techs = users.filter((u) => u.role === "tech");
  const mine = ME.role === "tech" ? techs.filter((t) => t.id === ME.uid) : techs;
  const bals = custodyBalances(movs).filter((b) => mine.some((t) => t.id === b.techId));

  page.replaceChildren(
    el("h2", { class: "title" }, "عهدة الفنيين"),
    readErr ? el("div", { class: "card", style: "border-color:#f0d0d0;background:#fdf6f6;margin-bottom:10px" },
      el("div", { class: "tiny", style: "color:#8a2b2b;font-weight:700" }, readErr.text)) : null,
    el("div", { class: "subtitle" }, ME.role === "tech" ? "اللي معاك دلوقتي" : "اللي مع كل فني — منفصلة عن رصيد المخزن"),
    ...(mine.length ? mine.map((t) => {
      const items = bals.filter((b) => b.techId === t.id);
      const total = items.reduce((s, i) => s + i.qty, 0);
      return el("div", { class: "card" },
        el("div", { class: "row between" },
          el("div", {}, el("h3", {}, t.name || t.email), el("div", { class: "muted" }, arNum(items.length) + " صنف · " + arNum(total) + " قطعة")),
          el("button", { class: "btn sm ghost", onclick: () => location.hash = "#/custody/" + t.id }, "تفاصيل")),
        items.length ? el("div", { class: "tiny", style: "margin-top:6px" }, items.slice(0, 4).map((i) => `${i.partName} × ${arNum(i.qty)}`).join(" · ")) : el("div", { class: "tiny", style: "margin-top:6px" }, "العهدة فاضية."));
    }) : [emptyState("مفيش فنيين.")])
  );
  return page;
}

export async function renderTechCustody(ME, techId) {
  const page = el("div", { class: "page" }, loadingState());
  const [movs, users] = await Promise.all([listCustodyMovements(), listUsers().catch(() => [])]);
  const tech = users.find((u) => u.id === techId);
  if (!tech) { page.replaceChildren(emptyState("الفني مش موجود.")); return page; }
  if (ME.role === "tech" && ME.uid !== techId) { page.replaceChildren(emptyState("ده مش حسابك.")); return page; }
  const items = custodyBalances(movs).filter((b) => b.techId === techId);
  const history = movs.filter((m) => m.techId === techId).slice(0, 25);

  page.replaceChildren(
    el("button", { class: "back", onclick: () => location.hash = "#/custody" }, "→ رجوع للعهد"),
    el("div", { class: "card" },
      el("h3", {}, tech.name || tech.email),
      el("div", { class: "muted" }, [tech.phone, tech.specialty].filter(Boolean).join(" · ")),
      can(ME, "parts.write") || can(ME, "parts.request")
        ? el("div", { class: "actions" },
            el("button", { class: "btn primary sm", onclick: () => openMove(ME, tech, "in") }, "صرف من المخزن"),
            el("button", { class: "btn ghost sm", onclick: () => openMove(ME, tech, "use") }, "استهلاك على أمر شغل"),
            el("button", { class: "btn ghost sm", onclick: () => openMove(ME, tech, "back") }, "إرجاع للمخزن"))
        : null),
    el("div", { class: "section-title" }, "اللي معاه"),
    ...(items.length ? items.map((i) => el("div", { class: "card row between" },
      el("div", {}, el("h3", {}, i.partName), el("div", { class: "tiny" }, "آخر حركة " + fmtDateTime(i.last))),
      el("span", { class: "pill " + (i.qty > 0 ? "done" : "late") }, arNum(i.qty)))) : [emptyState("العهدة فاضية.")]),
    el("div", { class: "section-title" }, "آخر الحركات"),
    ...(history.length ? history.map((m) => el("div", { class: "card" },
      el("div", { class: "row between" },
        el("div", {}, el("h3", {}, (m.type || m.kind) + " · " + (m.partName || "")),
          el("div", { class: "muted" }, [m.woCode, m.reason].filter(Boolean).join(" · "))),
        el("span", { class: "tiny" }, arNum(m.qty))),
      el("div", { class: "tiny" }, fmtDateTime(m.createdAt) + " · " + (m.userName || "")))) : [emptyState("مفيش حركات.")])
  );
  return page;
}

async function openMove(ME, tech, kind) {
  const partsRes = await getDocs(query(collection(db, "parts"), orderBy("name", "asc"), limit(700)));
  const parts = partsRes.docs.map((d) => ({ id: d.id, ...d.data() }));
  const wos = kind === "use" ? await listWorkOrders(ME, 100) : [];
  openSheet(CUSTODY_TYPES[kind], tech.name || "", (close) => {
    const body = el("div", {},
      el("div", { class: "field" }, el("label", {}, "الصنف"),
        el("select", { id: "m_part" }, el("option", { value: "" }, "اختر…"), parts.map((p) => el("option", { value: p.id }, p.name)))),
      el("div", { class: "field" }, el("label", {}, "الكمية"), el("input", { id: "m_qty", type: "number", value: "1" })),
      kind === "use" ? el("div", { class: "field" }, el("label", {}, "أمر الشغل"),
        el("select", { id: "m_wo" }, el("option", { value: "" }, "بدون"), wos.map((w) => el("option", { value: w.id }, `${w.woCode} — ${w.customerName || ""}`)))) : null,
      el("div", { class: "field" }, el("label", {}, "السبب / ملاحظة"), el("input", { id: "m_reason" })),
      el("button", { class: "btn primary block", onclick: async (e) => {
        const part = parts.find((p) => p.id === document.getElementById("m_part").value);
        if (!part) { toast("اختر الصنف", true); return; }
        const woId = kind === "use" ? document.getElementById("m_wo").value : "";
        const wo = wos.find((w) => w.id === woId);
        e.target.disabled = true;
        try {
          await recordCustodyMove({
            type: kind, tech, part, qty: Number(document.getElementById("m_qty").value),
            workOrder: wo, reason: document.getElementById("m_reason").value.trim(), user: ME,
            adjustWarehouse: kind !== "use"
          });
          close(); toast("اتسجل"); location.reload();
        } catch (err) { toast(err.message || String(err), true); e.target.disabled = false; }
      } }, "تسجيل"));
    return body;
  });
}
