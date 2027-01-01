/* دورة طلب وصرف القطع.
   قرارات بلال (1 يناير): الصرف من المخزن الرئيسي مباشرة والعهدة امتداد بعدين ·
   أمين المخزن يقدر يصرف أقل من المطلوب والباقي يفضل على الطلب · الفني يشوف المتاح
   ومكان الصنف بس، ممنوع يشوف تكلفة أو مورد · أمين المخزن هو اللي يعتمد المرتجع. */
import { db, collection, doc, getDoc, getDocs, addDoc, updateDoc, query, where, limit, serverTimestamp, runTransaction } from "./fb.js?v=prev27";
import { el, toast, arNum, fmtDateTime, openSheet, emptyState, loadingState, describeReadError, arError } from "./ui.js?v=prev27";
import { can, logActivity, listWorkOrders } from "./store.js?v=prev27";

export const REQ_STATE = {
  pending: "مطلوب", approved: "معتمد", rejected: "مرفوض",
  issued: "مصروف", partial: "مصروف جزئي", canceled: "ملغي"
};
const STATE_CLASS = {
  "مطلوب": "new", "معتمد": "work", "مرفوض": "late",
  "مصروف": "done", "مصروف جزئي": "money", "ملغي": ""
};
export const OPEN_STATES = [REQ_STATE.pending, REQ_STATE.approved, REQ_STATE.partial];

const pad = (n) => String(n).padStart(4, "0");
const pill = (s) => el("span", { class: "pill " + (STATE_CLASS[s] || "") }, s || "—");
const num = (v) => (v === null || v === undefined || v === "" ? null : Number(v));
const isKeeper = (u) => can(u, "parts.write") || u?.role === "admin" || u?.role === "inventory";

export async function nextRequestCode() {
  const ref = doc(db, "counters", "part_requests");
  return await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const seq = snap.exists() ? Number(snap.data().seq || 0) + 1 : 1;
    tx.set(ref, { seq, updatedAt: serverTimestamp() }, { merge: true });
    return "PR-" + pad(seq);
  });
}

export async function createPartRequest({ workOrderId, workOrderCode, partId, partName, partCode, qty, note }, user) {
  const amount = Number(qty);
  if (!partId) throw new Error("اختار الصنف الأول");
  if (!workOrderId) throw new Error("الطلب لازم يكون مربوط بأمر شغل");
  if (!(amount > 0)) throw new Error("الكمية لازم تكون أكبر من صفر");
  const code = await nextRequestCode();
  const ref = await addDoc(collection(db, "part_requests"), {
    requestCode: code,
    workOrderId, workOrderCode: workOrderCode || "",
    partId, partName: partName || "", partCode: partCode || "",
    qty: amount, issuedQty: 0,
    requestedBy: user?.uid || null, requestedByName: user?.name || "",
    requestedAt: serverTimestamp(),
    state: REQ_STATE.pending,
    approvedBy: null, approvedAt: null, approvedByName: "",
    note: note || "", fromCustody: false
  });
  await logActivity(user, "طلب قطعة", code, `${partName || partCode || "صنف"} × ${amount}`);
  return { id: ref.id, requestCode: code };
}

export async function approvePartRequest(req, user) {
  if (req.state !== REQ_STATE.pending) throw new Error("الطلب مش في حالة تسمح بالاعتماد");
  await updateDoc(doc(db, "part_requests", req.id), {
    state: REQ_STATE.approved,
    approvedBy: user?.uid || null, approvedByName: user?.name || "",
    approvedAt: serverTimestamp()
  });
  await logActivity(user, "اعتماد طلب قطعة", req.requestCode || req.id, req.partName || "");
}

export async function rejectPartRequest(req, reason, user) {
  if (req.state !== REQ_STATE.pending) throw new Error("الطلب مش في حالة تسمح بالرفض");
  const why = String(reason || "").trim();
  if (!why) throw new Error("اكتب سبب الرفض");
  await updateDoc(doc(db, "part_requests", req.id), {
    state: REQ_STATE.rejected, note: why,
    approvedBy: user?.uid || null, approvedByName: user?.name || "",
    approvedAt: serverTimestamp()
  });
  await logActivity(user, "رفض طلب قطعة", req.requestCode || req.id, why);
}

export async function cancelPartRequest(req, user) {
  if (req.requestedBy !== (user?.uid || null)) throw new Error("تقدر تلغي طلبك انت بس");
  if (req.state !== REQ_STATE.pending) throw new Error("الطلب اتحرك — كلّم أمين المخزن");
  await updateDoc(doc(db, "part_requests", req.id), { state: REQ_STATE.canceled, canceledAt: serverTimestamp() });
  await logActivity(user, "إلغاء طلب قطعة", req.requestCode || req.id, req.partName || "");
}

/* الصرف: خصم من المخزن + حركة مخزون + تحديث الطلب في ترانساكشن واحد.
   مفتاح الحركة ثابت على الكمية المصروفة التراكمية، فإعادة المحاولة ما بتخصمش مرتين. */
export async function issuePartRequest(req, qty, user) {
  const amount = Number(qty);
  if (!(amount > 0)) throw new Error("الكمية لازم تكون أكبر من صفر");
  const reqRef = doc(db, "part_requests", req.id);
  const partRef = doc(db, "parts", req.partId);
  const res = await runTransaction(db, async (tx) => {
    const rs = await tx.get(reqRef);
    if (!rs.exists()) throw new Error("الطلب مش موجود");
    const r = rs.data();
    if (r.state !== REQ_STATE.approved && r.state !== REQ_STATE.partial) throw new Error("الطلب مش معتمد للصرف");
    const done = Number(r.issuedQty || 0);
    const wanted = Number(r.qty || 0);
    const remaining = wanted - done;
    if (remaining <= 0) throw new Error("الطلب اتصرف بالكامل");
    if (amount > remaining) throw new Error(`المتبقي على الطلب ${remaining} بس`);
    const ps = await tx.get(partRef);
    if (!ps.exists()) throw new Error("الصنف مش موجود في المخزن");
    const p = ps.data();
    const avail = Number(p.qty ?? 0);
    if (amount > avail) throw new Error(`المتاح في المخزن ${avail} بس من «${p.name || r.partName || "الصنف"}»`);
    const afterQty = avail - amount;
    const issuedTotal = done + amount;
    const state = issuedTotal >= wanted ? REQ_STATE.issued : REQ_STATE.partial;
    const opKey = "req-" + req.id + "-" + issuedTotal;
    tx.set(doc(db, "inventory_movements", opKey), {
      partId: req.partId, partName: p.name || r.partName || "", serial: String(p.serial || ""),
      type: "صرف", qty: -amount, beforeQty: avail, afterQty,
      reason: "صرف على طلب " + (r.requestCode || ""),
      workOrderId: r.workOrderId || null, requestId: req.id, opId: opKey,
      userId: user?.uid || null, userName: user?.name || "", createdAt: serverTimestamp()
    });
    tx.update(partRef, { qty: afterQty, updatedAt: serverTimestamp(), updatedBy: user?.uid || null });
    tx.update(reqRef, {
      state, issuedQty: issuedTotal, movementId: opKey,
      issuedBy: user?.uid || null, issuedByName: user?.name || "", issuedAt: serverTimestamp()
    });
    return { afterQty, issuedTotal, state, partName: p.name || r.partName || "", remaining: wanted - issuedTotal };
  });
  await logActivity(user, "صرف قطعة", req.requestCode || req.id,
    `${res.partName} × ${amount} · المتبقي ${res.remaining}`);
  return res;
}

export async function listPartRequests(user, max = 200) {
  const base = collection(db, "part_requests");
  const techOnly = user?.role === "tech";
  const q = techOnly
    ? query(base, where("requestedBy", "==", user.uid), limit(max))
    : query(base, limit(max));
  const res = await getDocs(q);
  const rows = res.docs.map((d) => ({ id: d.id, ...d.data() }));
  rows.sort((a, b) => (b.requestedAt?.seconds || 0) - (a.requestedAt?.seconds || 0));
  return rows;
}

/* ---------------- الواجهة ---------------- */
export async function renderRequests(ME) {
  const wrap = el("div", { class: "page" });
  wrap.append(el("h2", { class: "title" }, "طلبات القطع"));
  const body = el("div", {});
  wrap.append(body);
  let TAB = "open";

  const draw = async () => {
    body.replaceChildren(loadingState());
    let rows = [];
    try { rows = await listPartRequests(ME); }
    catch (e) { body.replaceChildren(emptyState(describeReadError(e))); return; }
    const shown = TAB === "open" ? rows.filter((r) => OPEN_STATES.includes(r.state))
      : TAB === "done" ? rows.filter((r) => r.state === REQ_STATE.issued || r.state === REQ_STATE.partial)
      : rows.filter((r) => r.state === REQ_STATE.rejected || r.state === REQ_STATE.canceled);

    const tabs = el("div", { class: "row", style: "gap:6px;margin-bottom:10px" },
      [["open", "مفتوحة"], ["done", "مصروفة"], ["closed", "مرفوضة وملغية"]].map(([k, label]) =>
        el("button", { class: "btn " + (TAB === k ? "primary" : ""), style: "flex:1;padding:9px 0;font-size:13px", onclick: () => { TAB = k; draw(); } }, label)));

    const list = el("div", {});
    if (!shown.length) list.append(emptyState("مفيش طلبات هنا"));
    for (const r of shown) {
      const wanted = Number(r.qty || 0), done = Number(r.issuedQty || 0), left = wanted - done;
      const card = el("div", { class: "card" },
        el("div", { class: "row between" },
          el("div", { class: "row", style: "gap:8px;flex-wrap:wrap" },
            el("b", {}, r.requestCode || "—"), pill(r.state)),
          el("span", { class: "pill" }, "أمر " + (r.workOrderCode || "—"))),
        el("div", { style: "margin-top:6px;font-weight:600" }, r.partName || "صنف غير موثق"),
        el("div", { class: "row between", style: "margin-top:6px;flex-wrap:wrap" },
          el("span", { class: "pill" }, "مطلوب " + arNum(wanted)),
          el("span", { class: "pill" }, "مصروف " + arNum(done)),
          el("span", { class: "pill" }, left > 0 ? "ناقص " + arNum(left) : "مكتمل")),
        el("div", { style: "margin-top:6px;font-size:12px;color:var(--mut)" },
          (r.requestedByName || "—") + (r.requestedAt ? " · " + fmtDateTime(r.requestedAt) : "")),
        r.note ? el("div", { style: "margin-top:6px;font-size:12.5px" }, r.note) : null);

      const actions = el("div", { class: "row", style: "gap:8px;margin-top:10px;flex-wrap:wrap" });
      if (isKeeper(ME)) {
        if (r.state === REQ_STATE.pending) {
          actions.append(
            el("button", { class: "btn primary", onclick: async () => {
              try { await approvePartRequest(r, ME); toast("تم اعتماد الطلب"); draw(); }
              catch (e) { toast(arError(e), true); }
            } }, "اعتماد"),
            el("button", { class: "btn", onclick: () => askReject(r) }, "رفض"));
        }
        if (r.state === REQ_STATE.approved || r.state === REQ_STATE.partial) {
          actions.append(el("button", { class: "btn primary", onclick: () => askIssue(r, left) }, "صرف"));
        }
      } else if (r.requestedBy === ME?.uid && r.state === REQ_STATE.pending) {
        actions.append(el("button", { class: "btn", onclick: async () => {
          try { await cancelPartRequest(r, ME); toast("تم إلغاء الطلب"); draw(); }
          catch (e) { toast(arError(e), true); }
        } }, "إلغاء الطلب"));
      }
      if (actions.childNodes.length) card.append(actions);
      list.append(card);
    }

    const head = el("div", { class: "row between", style: "margin-bottom:10px" },
      tabs,
      ME?.role === "tech" ? el("button", { class: "btn primary", onclick: () => askNew(ME, draw) }, "طلب جديد") : null);
    body.replaceChildren(head, list);
  };

  const askReject = (r) => {
    openSheet("رفض الطلب", r.requestCode || "", (close) => {
      const reason = el("input", { placeholder: "سبب الرفض (إلزامي)" });
      const btn = el("button", { class: "btn primary block", onclick: async () => {
        btn.disabled = true;
        try { await rejectPartRequest(r, reason.value, ME); toast("تم رفض الطلب"); close(); draw(); }
        catch (e) { toast(arError(e), true); btn.disabled = false; }
      } }, "تأكيد الرفض");
      return el("div", {}, el("div", { class: "field" }, el("label", {}, "السبب"), reason), btn);
    });
  };

  const askIssue = (r, left) => {
    openSheet("صرف من المخزن", r.partName || "", (close) => {
      const q = el("input", { type: "number", inputmode: "decimal", min: "0", step: "1", value: String(left > 0 ? left : "") });
      const btn = el("button", { class: "btn primary block", onclick: async () => {
        btn.disabled = true;
        try {
          const res = await issuePartRequest(r, Number(q.value), ME);
          toast(res.state === REQ_STATE.partial ? `اتصرف — الباقي ${arNum(res.remaining)} على الطلب` : "تم الصرف بالكامل");
          close(); draw();
        } catch (e) { toast(arError(e), true); btn.disabled = false; }
      } }, "تأكيد الصرف");
      return el("div", {},
        el("div", { class: "field" }, el("label", {}, "الكمية المصروفة (المتبقي " + arNum(left) + ")"), q),
        el("div", { style: "font-size:12.5px;color:var(--mut);margin-bottom:10px" },
          "لو الكمية أقل من المطلوب، الباقي بيفضل على الطلب ويبان للفني."),
        btn);
    });
  };

  const askNew = (ME2, redraw) => {
    openSheet("طلب قطعة جديدة", "مربوط بأمر شغل", (close) => {
      const woSel = el("select", {});
      const search = el("input", { placeholder: "اسم الصنف أو الكود" });
      const results = el("div", { style: "max-height:210px;overflow:auto" });
      const qty = el("input", { type: "number", inputmode: "decimal", min: "0", step: "1", value: "1" });
      const note = el("input", { placeholder: "ملاحظة (اختياري)" });
      let picked = null, PARTS = [];
      const drawResults = () => {
        const t = search.value.trim().toLowerCase();
        const rows = (t ? PARTS.filter((p) => (String(p.name || "") + " " + String(p.serial || "") + " " + String(p.code || "")).toLowerCase().includes(t)) : PARTS).slice(0, 30);
        results.replaceChildren(...(rows.length ? rows.map((p) => el("div", {
          class: "card tap",
          style: "padding:9px;margin-bottom:6px" + (picked && picked.id === p.id ? ";border:1.5px solid var(--pri)" : ""),
          onclick: () => { picked = p; drawResults(); }
        },
          el("div", { style: "font-weight:600;font-size:13.5px" }, p.name || "صنف غير موثق"),
          el("div", { class: "row", style: "gap:6px;margin-top:4px;flex-wrap:wrap" },
            el("span", { class: "pill" }, "متاح " + (p.qty === null || p.qty === undefined || p.qty === "" ? "غير موثق" : arNum(p.qty))),
            el("span", { class: "pill" }, p.location || "مكان غير موثق")))
        ) : [emptyState("مفيش نتيجة")]));
      };
      const btn = el("button", { class: "btn primary block", onclick: async () => {
        btn.disabled = true;
        try {
          if (!picked) throw new Error("اختار الصنف الأول");
          const wo = woSel.value ? WOS.find((w) => w.id === woSel.value) : null;
          await createPartRequest({
            workOrderId: woSel.value, workOrderCode: wo?.code || wo?.orderCode || "",
            partId: picked.id, partName: picked.name || "", partCode: picked.serial || picked.code || "",
            qty: Number(qty.value), note: note.value
          }, ME2);
          toast("تم إرسال الطلب لأمين المخزن");
          close(); redraw();
        } catch (e) { toast(arError(e), true); btn.disabled = false; }
      } }, "إرسال الطلب");
      let WOS = [];
      (async () => {
        try {
          const [parts, wos] = await Promise.all([
            import("./inventory.js?v=prev27").then((m) => m.loadParts()),
            listWorkOrders(ME2, 60)
          ]);
          PARTS = (parts || []).filter((p) => p);
          WOS = (wos || []).filter((w) => !["تم إغلاق الطلب", "ملغي"].includes(w.status));
          woSel.replaceChildren(el("option", { value: "" }, "اختار أمر الشغل"),
            ...WOS.map((w) => el("option", { value: w.id }, (w.code || w.orderCode || "أمر") + " · " + (w.customerName || w.customer || "—"))));
          drawResults();
        } catch (e) { toast(describeReadError(e), true); }
      })();
      return el("div", {},
        el("div", { class: "field" }, el("label", {}, "أمر الشغل"), woSel),
        el("div", { class: "field" }, el("label", {}, "الصنف"), search),
        results,
        el("div", { class: "field", style: "margin-top:8px" }, el("label", {}, "الكمية"), qty),
        el("div", { class: "field" }, el("label", {}, "ملاحظة"), note),
        btn);
    });
  };

  await draw();
  return wrap;
}
