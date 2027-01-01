import { db, collection, doc, getDoc, getDocs, query, where, orderBy, limit, addDoc, serverTimestamp } from "./fb.js?v=prev22";
import { dayGet, dayDrop, sessionDrop } from "./cache.js?v=prev22";
import { el, toast, arNum, fmtDate, openSheet, emptyState, loadingState, DEVICES, statusPill } from "./ui.js?v=prev22";
import { can, editRecord, logActivity, nextCustomerCode } from "./store.js?v=prev22";

export async function listCustomers(max = 400) {
  return dayGet("customers", async () => {
    const res = await getDocs(query(collection(db, "customers"), orderBy("updatedAt", "desc"), limit(max)));
    return res.docs.map((d) => ({ id: d.id, ...d.data() }));
  });
}

export async function renderCustomers(ME) {
  const page = el("div", { class: "page" }, loadingState());
  const all = await listCustomers().catch(() => []);
  let q = "";
  const list = el("div", {});
  const draw = () => {
    const rows = q ? all.filter((c) => [c.name, c.phone, c.code, c.village].join(" ").includes(q)) : all;
    list.replaceChildren(...(rows.length ? rows.map(customerCard) : [emptyState("مفيش عملاء لسه.")]));
  };
  page.replaceChildren(
    el("div", { class: "row between" },
      el("div", {}, el("h2", { class: "title" }, "العملاء"), el("div", { class: "subtitle" }, arNum(all.length) + " عميل")),
      can(ME, "bookings.write")
        ? el("button", { class: "btn primary sm", onclick: () => openNewCustomer(ME) }, "+ عميل")
        : null),
    el("div", { class: "search" }, el("input", { placeholder: "دوّر بالاسم أو التليفون أو الكود", oninput: (e) => { q = e.target.value.trim(); draw(); } })),
    list
  );
  draw();
  return page;
}

function customerCard(c) {
  return el("div", { class: "card tap", onclick: () => location.hash = "#/customers/" + c.id },
    el("div", { class: "row between" },
      el("div", {}, el("h3", {}, c.name || "—"),
        el("div", { class: "muted" }, [c.phone, c.village || c.area].filter(Boolean).join(" · "))),
      el("span", { class: "pill" }, c.code || "")),
    c.updatedAt ? el("div", { class: "tiny", style: "margin-top:4px" }, "آخر تحديث " + fmtDate(c.updatedAt)) : null);
}

export async function renderCustomer(ME, id) {
  const page = el("div", { class: "page" }, loadingState());
  const snap = await getDoc(doc(db, "customers", id));
  if (!snap.exists()) { page.replaceChildren(emptyState("العميل مش موجود.")); return page; }
  const c = { id: snap.id, ...snap.data() };
  const bk = await getDocs(query(collection(db, "bookings"), where("phone", "==", c.phone), limit(50))).catch(() => ({ docs: [] }));
  const bookings = bk.docs.map((d) => ({ id: d.id, ...d.data() }));
  const devices = Array.isArray(c.devices) ? c.devices : [];

  const deviceCards = devices.map((d) => el("div", { class: "card" },
    el("div", { class: "row between" },
      el("div", {}, el("h3", {}, d.device || "—"),
        el("div", { class: "muted" }, [d.brand, d.model, d.serial].filter(Boolean).join(" · "))),
      can(ME, "bookings.write")
        ? el("button", { class: "btn sm ghost", onclick: () => openEditDevice(ME, { ...d, _owner: c }) }, "تعديل")
        : null)));

  const bookingCards = bookings.map((b) => el("div", { class: "card tap", onclick: () => location.hash = "#/bookings/" + b.id },
    el("div", { class: "row between" },
      el("div", {}, el("h3", {}, b.device || "—"), el("div", { class: "muted" }, b.problem || "")),
      statusPill(b.status)),
    el("div", { class: "tiny", style: "margin-top:4px" }, (b.orderCode || "") + " · " + fmtDate(b.createdAt))));

  page.replaceChildren(
    el("button", { class: "back", onclick: () => location.hash = "#/customers" }, "→ رجوع للعملاء"),
    el("div", { class: "card" },
      el("div", { class: "row between" }, el("h3", {}, c.name || "—"), el("span", { class: "pill" }, c.code || "")),
      el("dl", { class: "kv", style: "margin-top:8px" },
        el("dt", {}, "التليفون"), el("dd", {}, c.phone || "—"),
        el("dt", {}, "المركز"), el("dd", {}, c.city || "—"),
        el("dt", {}, "القرية/الحي"), el("dd", {}, c.village || c.area || "—"),
        el("dt", {}, "العنوان"), el("dd", {}, c.address || "—")),
      can(ME, "bookings.write")
        ? el("div", { class: "actions" }, el("button", { class: "btn sm ghost", onclick: () => openEditCustomer(ME, c) }, "تعديل بيانات العميل"))
        : null),
    el("div", { class: "section-title" }, "أجهزة العميل"),
    can(ME, "bookings.write")
      ? el("button", { class: "btn ghost sm", style: "margin-bottom:8px", onclick: () => openAddDevice(ME, c) }, "+ إضافة جهاز")
      : null,
    ...(deviceCards.length ? deviceCards : [emptyState("مفيش أجهزة مسجلة.")]),
    el("div", { class: "section-title" }, "حجوزات العميل"),
    ...(bookingCards.length ? bookingCards : [emptyState("مفيش حجوزات.")])
  );
  return page;
}

function openEditCustomer(ME, c) {
  openSheet("تعديل عميل", c.code || "", (close) => el("div", {},
    el("div", { class: "field" }, el("label", {}, "الاسم"), el("input", { id: "c_name", value: c.name || "" })),
    el("div", { class: "field" }, el("label", {}, "التليفون"), el("input", { id: "c_phone", value: c.phone || "", inputmode: "tel" })),
    el("div", { class: "field" }, el("label", {}, "المركز"), el("input", { id: "c_city", value: c.city || "" })),
    el("div", { class: "field" }, el("label", {}, "القرية/الحي"), el("input", { id: "c_village", value: c.village || "" })),
    el("div", { class: "field" }, el("label", {}, "العنوان"), el("input", { id: "c_address", value: c.address || "" })),
    el("button", { class: "btn primary block", onclick: async (e) => {
      const patch = {
        name: document.getElementById("c_name").value.trim(),
        phone: document.getElementById("c_phone").value.replace(/\D/g, ""),
        city: document.getElementById("c_city").value.trim(),
        village: document.getElementById("c_village").value.trim(),
        address: document.getElementById("c_address").value.trim()
      };
      e.target.disabled = true;
      try {
        await editRecord("customers", c.id, c, patch, ME, c.name || c.id, ["name", "phone", "city", "village", "address"]);
        close(); toast("اتحفظ"); location.reload();
      } catch (err) { toast("مقدرتش أحفظ: " + (err.code || err.message || err), true); e.target.disabled = false; }
    } }, "حفظ")
  ));
}

function openNewCustomer(ME) {
  openSheet("عميل جديد", "بيتسجل بكود عميل", (close) => el("div", {},
    el("div", { class: "field" }, el("label", {}, "الاسم"), el("input", { id: "n_name" })),
    el("div", { class: "field" }, el("label", {}, "التليفون"), el("input", { id: "n_phone", inputmode: "tel" })),
    el("div", { class: "field" }, el("label", {}, "القرية/العنوان"), el("input", { id: "n_village" })),
    el("button", { class: "btn primary block", onclick: async (e) => {
      const name = document.getElementById("n_name").value.trim();
      const phone = document.getElementById("n_phone").value.replace(/\D/g, "");
      if (!name || !phone) { toast("الاسم والتليفون مطلوبين", true); return; }
      e.target.disabled = true;
      try {
        const code = await nextCustomerCode();
        dayDrop("customers");
        await addDoc(collection(db, "customers"), {
          name, phone, code, city: "", village: document.getElementById("n_village").value.trim(), address: "",
          createdAt: serverTimestamp(), createdBy: ME.uid, updatedAt: serverTimestamp(), updatedBy: ME.uid
        });
        await logActivity(ME, "إضافة عميل", code, name);
        close(); toast("اتسجل " + code); location.reload();
      } catch (err) { toast("مقدرتش أحفظ: " + (err.code || err.message || err), true); e.target.disabled = false; }
    } }, "حفظ")
  ));
}

function openAddDevice(ME, c) {
  openSheet("جهاز جديد", c.name || "", (close) => el("div", {},
    el("div", { class: "field" }, el("label", {}, "نوع الجهاز"),
      el("select", { id: "d_device" }, DEVICES.map((d) => el("option", { value: d }, d)))),
    el("div", { class: "field" }, el("label", {}, "الماركة"), el("input", { id: "d_brand" })),
    el("div", { class: "field" }, el("label", {}, "الموديل"), el("input", { id: "d_model" })),
    el("div", { class: "field" }, el("label", {}, "الرقم التسلسلي"), el("input", { id: "d_serial" })),
    el("button", { class: "btn primary block", onclick: async (e) => {
      const list = Array.isArray(c.devices) ? c.devices.slice() : [];
      const dev = {
        id: "d" + Date.now(),
        device: document.getElementById("d_device").value,
        brand: document.getElementById("d_brand").value.trim(),
        model: document.getElementById("d_model").value.trim(),
        serial: document.getElementById("d_serial").value.trim(),
        addedAt: new Date().toISOString(), addedBy: ME.name || ME.email
      };
      list.push(dev);
      e.target.disabled = true;
      try {
        await editRecord("customers", c.id, { devices: c.devices || [] }, { devices: list }, ME, c.name || c.id, ["devices"]);
        await logActivity(ME, "إضافة جهاز", c.name || c.id, dev.device);
        close(); toast("اتسجل"); location.reload();
      } catch (err) { toast("مقدرتش أحفظ: " + (err.code || err.message || err), true); e.target.disabled = false; }
    } }, "حفظ")
  ));
}

function openEditDevice(ME, d) {
  openSheet("تعديل جهاز", d._owner?.name || "", (close) => el("div", {},
    el("div", { class: "field" }, el("label", {}, "نوع الجهاز"),
      el("select", { id: "e_d_device" }, DEVICES.map((x) => el("option", { value: x, selected: x === d.device }, x)))),
    el("div", { class: "field" }, el("label", {}, "الماركة"), el("input", { id: "e_d_brand", value: d.brand || "" })),
    el("div", { class: "field" }, el("label", {}, "الموديل"), el("input", { id: "e_d_model", value: d.model || "" })),
    el("div", { class: "field" }, el("label", {}, "الرقم التسلسلي"), el("input", { id: "e_d_serial", value: d.serial || "" })),
    el("button", { class: "btn primary block", onclick: async (e) => {
      const owner = d._owner;
      const patch = {
        device: document.getElementById("e_d_device").value,
        brand: document.getElementById("e_d_brand").value.trim(),
        model: document.getElementById("e_d_model").value.trim(),
        serial: document.getElementById("e_d_serial").value.trim()
      };
      const list = (Array.isArray(owner.devices) ? owner.devices : []).map((x) => x.id === d.id ? { ...x, ...patch } : x);
      e.target.disabled = true;
      try {
        await editRecord("customers", owner.id, { devices: owner.devices || [] }, { devices: list }, ME, owner.name || owner.id, ["devices"]);
        close(); toast("اتحفظ"); location.reload();
      } catch (err) { toast("مقدرتش أحفظ: " + (err.code || err.message || err), true); e.target.disabled = false; }
    } }, "حفظ")
  ));
}
