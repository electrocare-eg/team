import { db, collection, doc, getDoc, getDocs, addDoc, query, orderBy, limit, startAfter, serverTimestamp, runTransaction } from "./fb.js?v=532";
import { dayGet, dayDrop } from "./cache.js?v=532";
import { el, toast, arNum, money, fmtDate, fmtDateTime, openSheet, emptyState, loadingState, statusPill, arError } from "./ui.js?v=532";
import { can, logActivity, editRecord, listWorkOrders } from "./store.js?v=532";
import { getSettings } from "./settings.js?v=532";

const pad4 = (n) => String(n).padStart(4, "0");

export async function nextInvoiceCode() {
  const ref = doc(db, "counters", "invoice");
  const year = new Date().getFullYear();
  return await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    let seq = 1;
    if (snap.exists()) {
      const d = snap.data();
      seq = (d.year === year ? (d.seq || 0) : 0) + 1;
    }
    tx.set(ref, { year, seq, updatedAt: serverTimestamp() }, { merge: true });
    return `INV-${year}-${pad4(seq)}`;
  });
}

const PAGE = 300;

/** بيقرا كل الصفحات — الأرقام المالية مايصحش تتحسب على أول ٣٠٠ سجل بس */
async function readAll(name, orderField) {
  const out = [];
  let last = null;
  for (let i = 0; i < 40; i++) {
    const q = last
      ? query(collection(db, name), orderBy(orderField, "desc"), startAfter(last), limit(PAGE))
      : query(collection(db, name), orderBy(orderField, "desc"), limit(PAGE));
    const res = await getDocs(q);
    res.docs.forEach((d) => out.push({ id: d.id, ...d.data() }));
    if (res.docs.length < PAGE) break;
    last = res.docs[res.docs.length - 1];
  }
  return out;
}

export async function listInvoices(max = 0) {
  const all = await dayGet("invoices", () => readAll("invoices", "createdAt"));
  return max ? all.slice(0, max) : all;
}

export async function listPayments(invoiceId = null) {
  const all = await dayGet("payments", () => readAll("payments", "createdAt"));
  return invoiceId ? all.filter((p) => p.invoiceId === invoiceId) : all;
}

const totalOf = (inv) => {
  const t = Number(inv.inspectionFee || 0) + Number(inv.repairCost || 0) + Number(inv.partsCost || 0) - Number(inv.discount || 0);
  return Math.max(0, Math.round(t * 100) / 100);
};

export async function renderInvoices(ME) {
  const page = el("div", { class: "page" }, loadingState());
  const [invs, pays] = await Promise.all([listInvoices(), listPayments()]);
  const paidBy = {};
  pays.forEach((p) => { paidBy[p.invoiceId] = (paidBy[p.invoiceId] || 0) + Number(p.amount || 0); });
  const totalAll = invs.reduce((s, i) => s + totalOf(i), 0);
  const paidAll = Object.values(paidBy).reduce((s, v) => s + v, 0);

  const loadedAt = new Date();
  page.replaceChildren(
    el("div", { class: "page-head" },
      el("h2", { class: "title" }, "الفواتير والتحصيل"),
      can(ME, "invoices.write")
        ? el("button", { class: "btn primary sm", onclick: () => openNewInvoice(ME) }, "+ فاتورة")
        : null),
    el("div", { class: "t-meta", style: "margin:-4px 0 10px;color:var(--mut)" }, "الأرقام دي من آخر تحميل " + fmtDateTime(loadedAt) + " — مش لحظية"),
    ...(invs.length
      ? [el("div", { class: "stats" },
          el("div", { class: "stat" }, el("b", {}, arNum(totalAll.toFixed(0))), el("span", {}, "إجمالي الفواتير")),
          el("div", { class: "stat acc" }, el("b", {}, arNum(paidAll.toFixed(0))), el("span", {}, "المحصّل")),
          el("div", { class: "stat warn" }, el("b", {}, arNum((totalAll - paidAll).toFixed(0))), el("span", {}, "المتبقي"))),
        ...invs.map((i) => invoiceCard(i, paidBy[i.id] || 0, ME))]
      : [emptyState("مفيش فواتير لسه.")])
  );
  return page;
}

function invoiceCard(inv, paid, ME) {
  const total = totalOf(inv);
  const remaining = Math.max(0, total - paid);
  return el("div", { class: "card tap", onclick: () => location.hash = "#/invoices/" + inv.id },
    el("div", { class: "row between" },
      el("div", {}, el("h3", {}, inv.customerName || "—"),
        el("div", { class: "muted" }, [inv.invoiceCode, inv.woCode].filter(Boolean).join(" · "))),
      el("span", { class: "pill " + (remaining <= 0 ? "done" : "money") }, remaining <= 0 ? "مدفوعة" : "متبقي " + arNum(remaining))),
    el("div", { class: "row between", style: "margin-top:6px" },
      el("span", { class: "tiny" }, "الإجمالي " + money(total)),
      el("span", { class: "tiny" }, "مدفوع " + money(paid))));
}

export async function renderInvoice(ME, id) {
  const page = el("div", { class: "page" }, loadingState());
  const snap = await getDoc(doc(db, "invoices", id));
  if (!snap.exists()) { page.replaceChildren(emptyState("الفاتورة مش موجودة.")); return page; }
  const inv = { id: snap.id, ...snap.data() };
  const pays = await listPayments(id);
  const paid = pays.reduce((s, p) => s + Number(p.amount || 0), 0);
  const total = totalOf(inv);
  const remaining = Math.max(0, total - paid);

  page.replaceChildren(
    el("button", { class: "back", onclick: () => location.hash = "#/invoices" }, "→ رجوع للفواتير"),
    el("div", { class: "card" },
      el("div", { class: "row between" }, el("h3", {}, inv.invoiceCode || "—"), el("span", { class: "pill " + (remaining <= 0 ? "done" : "money") }, remaining <= 0 ? "مدفوعة" : "متبقي")),
      el("dl", { class: "kv", style: "margin-top:8px" },
        el("dt", {}, "العميل"), el("dd", {}, inv.customerName || "—"),
        el("dt", {}, "أمر الشغل"), el("dd", {}, inv.woCode || "—"),
        el("dt", {}, "معاينة"), el("dd", {}, money(inv.inspectionFee)),
        el("dt", {}, "إصلاح"), el("dd", {}, money(inv.repairCost)),
        el("dt", {}, "قطع غيار"), el("dd", {}, money(inv.partsCost)),
        el("dt", {}, "خصم"), el("dd", {}, money(inv.discount) + (inv.inspectionDeducted ? " (منها معاينة)" : "")),
        el("dt", {}, "الإجمالي"), el("dd", {}, money(total)),
        el("dt", {}, "مدفوع"), el("dd", {}, money(paid)),
        el("dt", {}, "المتبقي"), el("dd", {}, money(remaining))),
      el("div", { class: "actions" },
        can(ME, "payments.write") && remaining > 0
          ? el("button", { class: "btn primary sm", onclick: () => openPayment(ME, inv, remaining) }, "تسجيل دفعة")
          : null,
        can(ME, "invoices.write") ? el("button", { class: "btn ghost sm", onclick: () => openEditInvoice(ME, inv) }, "تعديل") : null,
        can(ME, "invoices.write") && !inv.inspectionDeducted && Number(inv.inspectionFee || 0) > 0
          ? el("button", { class: "btn ghost sm", onclick: async () => {
              try {
                await editRecord("invoices", inv.id, inv,
                  { discount: Number(inv.discount || 0) + Number(inv.inspectionFee || 0), inspectionDeducted: true },
                  ME, inv.invoiceCode || inv.id, ["discount", "inspectionDeducted"]);
                toast("اتخصمت المعاينة مرة واحدة"); location.reload();
              } catch (err) { toast("مقدرتش: " + arError(err), true); }
            } }, "خصم المعاينة مرة واحدة")
          : null,
        inv.inspectionDeducted ? el("span", { class: "pill done" }, "المعاينة اتخصمت") : null)),

    el("div", { class: "section-title" }, "الدفعات"),
    ...(pays.length ? pays.map((p) => el("div", { class: "card" },
      el("div", { class: "row between" },
        el("div", {}, el("h3", {}, money(p.amount)), el("div", { class: "muted" }, [p.method, p.note].filter(Boolean).join(" · "))),
        el("span", { class: "tiny" }, fmtDateTime(p.createdAt))),
      el("div", { class: "tiny", style: "margin-top:4px" }, "استلمها: " + (p.receiver || p.byName || "—") + (p.refNo ? " · مرجع " + p.refNo : ""))))
      : [emptyState("مفيش دفعات.")])
  );
  return page;
}

function openNewInvoice(ME, presetWo) {
  openSheet("فاتورة جديدة", "بتترقم INV-سنة-تسلسل مستقلة عن كود الطلب", (close) => {
    const body = el("div", {},
      el("div", { class: "field" }, el("label", {}, "أمر الشغل"), el("select", { id: "i_wo" }, el("option", { value: "" }, "بدون أمر شغل"))),
      el("div", { class: "field" }, el("label", {}, "اسم العميل"), el("input", { id: "i_name" })),
      el("div", { class: "field" }, el("label", {}, "رسوم المعاينة"), el("input", { id: "i_fee", type: "number", value: "250" })),
      el("div", { class: "field" }, el("label", {}, "تكلفة الإصلاح"), el("input", { id: "i_repair", type: "number" })),
      el("div", { class: "field" }, el("label", {}, "قطع الغيار"), el("input", { id: "i_parts", type: "number" })),
      el("div", { class: "field" }, el("label", {}, "خصم"), el("input", { id: "i_disc", type: "number" })),
      el("button", { class: "btn primary block", id: "i_save" }, "حفظ")
    );
    /* لو الفاتورة جاية من أمر شغل: الأمر مختار والاسم متعبّي قبل أي تحميل (بيشتغل أوفلاين كمان) */
    if (presetWo) {
      const sel0 = body.querySelector("#i_wo");
      sel0.append(el("option", { value: presetWo.id }, `${presetWo.woCode || ""} — ${presetWo.customerName || ""}`));
      sel0.value = presetWo.id;
      body.querySelector("#i_name").value = presetWo.customerName || "";
    }
    listWorkOrders(ME, 100).then((wos) => {
      const sel = body.querySelector("#i_wo");
      wos.filter((w) => !presetWo || w.id !== presetWo.id).forEach((w) => sel.append(el("option", { value: w.id }, `${w.woCode || ""} — ${w.customerName || ""}`)));
      if (presetWo) sel.value = presetWo.id;
      sel.onchange = () => {
        const w = wos.find((x) => x.id === sel.value);
        if (w) body.querySelector("#i_name").value = w.customerName || "";
      };
    }).catch(() => {});
    body.querySelector("#i_save").onclick = async (e) => {
      e.target.disabled = true;
      try {
        const code = await nextInvoiceCode();
        const woId = document.getElementById("i_wo").value;
        const wo = woId ? (await getDoc(doc(db, "work_orders", woId))).data() : null;
        dayDrop("invoices");
        const _fee = Number(document.getElementById("i_fee").value) || 0;
        const _rep = Number(document.getElementById("i_repair").value) || 0;
        const _prt = Number(document.getElementById("i_parts").value) || 0;
        const _dsc = Number(document.getElementById("i_disc").value) || 0;
        const _tot = _fee + _rep + _prt - _dsc;
        const ref = await addDoc(collection(db, "invoices"), {
          invoiceCode: code, workOrderId: woId, woCode: wo?.woCode || "",
          customerName: document.getElementById("i_name").value.trim() || wo?.customerName || "",
          customerId: wo?.customerId || "", phone: wo?.phone || "",
          inspectionFee: Number(document.getElementById("i_fee").value) || 0,
          repairCost: Number(document.getElementById("i_repair").value) || 0,
          partsCost: Number(document.getElementById("i_parts").value) || 0,
          discount: _dsc,
          /* الإجمالي والمتبقي محفوظين على الفاتورة — عشان الرئيسية تقرا المستحق بس مش كل الفواتير */
          total: _tot, paidAmount: 0, due: _tot > 0 ? _tot : 0,
          status: "مفتوحة",
          createdAt: serverTimestamp(), createdBy: ME.uid, updatedAt: serverTimestamp()
        });
        await logActivity(ME, "إنشاء فاتورة", code, document.getElementById("i_name").value.trim());
        close(); toast("الفاتورة " + code); location.hash = "#/invoices/" + ref.id;
      } catch (err) { toast("مقدرتش أحفظ: " + arError(err), true); e.target.disabled = false; }
    };
    return body;
  });
}

function openEditInvoice(ME, inv) {
  openSheet("تعديل " + (inv.invoiceCode || ""), "أي تعديل بيتسجل بالقديم والجديد", (close) => el("div", {},
    el("div", { class: "field" }, el("label", {}, "رسوم المعاينة"), el("input", { id: "e_fee", type: "number", value: inv.inspectionFee ?? 0 })),
    el("div", { class: "field" }, el("label", {}, "تكلفة الإصلاح"), el("input", { id: "e_repair", type: "number", value: inv.repairCost ?? 0 })),
    el("div", { class: "field" }, el("label", {}, "قطع الغيار"), el("input", { id: "e_parts", type: "number", value: inv.partsCost ?? 0 })),
    el("div", { class: "field" }, el("label", {}, "خصم"), el("input", { id: "e_disc", type: "number", value: inv.discount ?? 0 })),
    el("button", { class: "btn primary block", onclick: async (e) => {
      e.target.disabled = true;
      try {
        const patch = {
          inspectionFee: Number(document.getElementById("e_fee").value) || 0,
          repairCost: Number(document.getElementById("e_repair").value) || 0,
          partsCost: Number(document.getElementById("e_parts").value) || 0,
          discount: Number(document.getElementById("e_disc").value) || 0
        };
        await editRecord("invoices", inv.id, inv, patch, ME, inv.invoiceCode || inv.id, ["inspectionFee", "repairCost", "partsCost", "discount"]);
        close(); toast("اتحفظ"); location.reload();
      } catch (err) { toast("مقدرتش أحفظ: " + arError(err), true); e.target.disabled = false; }
    } }, "حفظ")));
}

async function openPayment(ME, inv, remaining) {
  const cfg = await getSettings();
  openSheet("تسجيل دفعة", inv.invoiceCode + " · المتبقي " + money(remaining), (close) => el("div", {},
    el("div", { class: "field" }, el("label", {}, "المبلغ"), el("input", { id: "p_amount", type: "number", value: remaining })),
    el("div", { class: "field" }, el("label", {}, "طريقة الدفع"),
      el("select", { id: "p_method" }, (cfg.paymentMethods || ["نقدي"]).map((m) => el("option", { value: m }, m)))),
    el("div", { class: "field" }, el("label", {}, "المستلم"), el("input", { id: "p_receiver", value: ME.name || "" })),
    el("div", { class: "field" }, el("label", {}, "مرجع العملية (اختياري)"), el("input", { id: "p_ref" })),
    el("div", { class: "field" }, el("label", {}, "ملاحظات"), el("input", { id: "p_note" })),
    el("button", { class: "btn primary block", onclick: async (e) => {
      const amount = Number(document.getElementById("p_amount").value);
      if (!(amount > 0)) { toast("المبلغ لازم يكون أكبر من صفر", true); return; }
      if (amount > remaining + 0.001) { toast("المبلغ أكبر من المتبقي (" + money(remaining) + ")", true); return; }
      e.target.disabled = true;
      try {
        dayDrop("payments");
        await addDoc(collection(db, "payments"), {
          invoiceId: inv.id, invoiceCode: inv.invoiceCode || "", customerName: inv.customerName || "",
          amount, method: document.getElementById("p_method").value,
          receiver: document.getElementById("p_receiver").value.trim(),
          refNo: document.getElementById("p_ref").value.trim(),
          note: document.getElementById("p_note").value.trim(),
          byId: ME.uid, byName: ME.name || ME.email || "",
          createdAt: serverTimestamp()
        });
        /* تحديث المتبقي على الفاتورة نفسها (المصدر اللي الرئيسية بتقرا منه) */
        try {
          const { updateDoc } = await import("./fb.js?v=532");
          const curTotal = Number(inv.total != null ? inv.total : (Number(inv.inspectionFee||0)+Number(inv.repairCost||0)+Number(inv.partsCost||0)-Number(inv.discount||0)));
          const curPaid = Number(inv.paidAmount || 0) + amount;
          const curDue = Math.max(0, curTotal - curPaid);
          await updateDoc(doc(db, "invoices", inv.id), { total: curTotal, paidAmount: curPaid, due: curDue, updatedAt: serverTimestamp() });
        } catch (e) { /* الدفعة اتسجلت — تحديث الفاتورة بيتعاد في المزامنة */ }
        await logActivity(ME, "تسجيل دفعة", inv.invoiceCode || inv.id, money(amount));
        close(); toast("الدفعة اتسجلت"); location.reload();
      } catch (err) { toast("مقدرتش أسجل: " + arError(err), true); e.target.disabled = false; }
    } }, "تسجيل")));
}

/* من شاشة أمر الشغل: نفس فورم الفاتورة بس الأمر مختار والعميل متعبّي */
export function openInvoiceForWorkOrder(ME, wo) {
  openNewInvoice(ME, wo || null);
}
