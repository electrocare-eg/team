import { db, collection, getDocs, addDoc, updateDoc, doc, serverTimestamp, query, orderBy, limit, writeBatch } from "./fb.js?v=41";
import { el, toast, arNum, money, openSheet, emptyState, loadingState } from "./ui.js?v=41";
import { can, logActivity, editRecord, adjustStock } from "./store.js?v=41";

let PARTS = [];
let TAB = "part";
let FAMILIES = [];
let DEVICES = [];

const serialText = (v) => (v === null || v === undefined || v === "") ? "" : String(v).replace(/\.0+$/, "");

export async function loadParts() {
  const res = await getDocs(query(collection(db, "parts"), orderBy("serial", "asc"), limit(800)));
  PARTS = res.docs.map((d) => ({ id: d.id, ...d.data() }));
  FAMILIES = [...new Set(PARTS.map((p) => p.family).filter(Boolean))].sort();
  DEVICES = [...new Set(PARTS.map((p) => p.device).filter(Boolean))].sort();
  return PARTS;
}

export async function renderInventory(ME) {
  const page = el("div", { class: "page" }, loadingState());
  const wrap = el("div", {}, page);
  if (!PARTS.length) await loadParts().catch(() => {});

  const draw = () => {
    const list = PARTS.filter((p) => (p.kind || "part") === TAB);
    const noQty = list.filter((p) => p.qty === null || p.qty === undefined || p.qty === "").length;
    page.replaceChildren(
      el("div", { class: "row between" },
        el("div", {}, el("h2", { class: "title" }, "المخزن"),
          el("div", { class: "subtitle" }, arNum(list.length) + " صنف · " + arNum(noQty) + " بدون كمية")),
        el("div", { class: "row" },
          can(ME, "parts.write") && !PARTS.length ? el("button", { class: "btn ghost sm", onclick: () => importCatalog(ME, draw) }, "استيراد الكتالوج") : null,
          can(ME, "parts.write") ? el("button", { class: "btn primary sm", onclick: () => openAddPart(ME, TAB, draw) }, "+ إضافة") : null)),
      el("div", { class: "chips" },
        [["part", "قطع غيار"], ["equipment", "معدات"]].map(([k, label]) =>
          el("button", { class: "chip" + (TAB === k ? " on" : ""), onclick: () => { TAB = k; draw(); } }, label))),
      el("div", { class: "search" }, el("input", { placeholder: "دوّر باسم الصنف", oninput: (e) => {
        const q = e.target.value.trim();
        listNode.replaceChildren(...(q ? list.filter((p) => (p.name || "").includes(q)) : list).map((p) => partCard(p, ME, draw)));
      } })),
      (listNode = el("div", {}, list.map((p) => partCard(p, ME, draw))))
    );
    if (!list.length) listNode.replaceChildren(emptyState("مفيش أصناف في القسم ده."));
  };
  let listNode;
  draw();
  return wrap;
}

export function nextSerial() {
  const nums = PARTS.map((p) => Number(p.serial)).filter((n) => Number.isFinite(n) && n > 0);
  return nums.length ? Math.max(...nums) + 1 : 1;
}

/* استيراد الكتالوج من seed/parts.json — بيستخدم مرة واحدة لو المخزن فاضي */
async function importCatalog(ME, redraw) {
  if (!confirm("استيراد كتالوج قطع الغيار كامل؟ (بيستخدم مرة واحدة لو المخزن فاضي)")) return;
  const res = await fetch("./seed/parts.json?v=" + Date.now());
  const rows = await res.json();
  let added = 0;
  for (let i = 0; i < rows.length; i += 400) {
    const batch = writeBatch(db);
    for (const r of rows.slice(i, i + 400)) {
      batch.set(doc(collection(db, "parts")), {
        serial: Number(r.serial) || null, name: r.name || "", family: r.family || "",
        device: r.device || "غير محدد", brand: r.brand || "", spec: r.spec || "",
        kind: r.kind || "part", qty: null, source: "seed",
        createdAt: serverTimestamp(), createdBy: ME.uid
      });
      added++;
    }
    await batch.commit();
  }
  await logActivity(ME, "استيراد الكتالوج", String(added), "");
  toast("اتستورد " + added + " صنف");
  redraw();
}

function partCard(p, ME, redraw) {
  const qty = (p.qty === null || p.qty === undefined || p.qty === "") ? "غير محددة" : arNum(p.qty);
  return el("div", { class: "card" },
    el("div", { class: "row between" },
      el("div", {}, el("h3", {}, p.name || "—"),
        el("div", { class: "muted" }, [p.family, p.device, p.brand, p.spec].filter(Boolean).join(" · "))),
      el("span", { class: "pill" + (qty === "غير محددة" ? " late" : "") }, qty)),
    el("div", { class: "row between", style: "margin-top:6px" },
      el("span", { class: "tiny" }, "مسلسل " + (serialText(p.serial) || "—")),
      can(ME, "parts.write") ? el("button", { class: "btn sm ghost", onclick: () => openEditPart(p, ME, redraw) }, "تعديل") : null));
}

function selectOrText(id, label, options, value = "") {
  const sel = el("select", { id: "f_" + id }, el("option", { value: "" }, "—"),
    options.map((o) => el("option", { value: o, selected: o === value }, o)),
    el("option", { value: "__new" }, "قيمة جديدة…"));
  const inp = el("input", { id: "f_" + id + "_new", placeholder: "اكتب القيمة الجديدة", hidden: true });
  sel.onchange = () => { inp.hidden = sel.value !== "__new"; };
  return el("div", { class: "field" }, el("label", {}, label), sel, inp);
}

const val = (id) => {
  const s = document.getElementById("f_" + id), n = document.getElementById("f_" + id + "_new");
  if (s && s.value === "__new") return (n && n.value.trim()) || "";
  return s ? s.value : "";
};

function openAddPart(ME, kind, redraw) {
  openSheet(kind === "equipment" ? "إضافة معدة" : "إضافة قطعة", "الشاشة تفضل مفتوحة بعد الحفظ — تضيف ورا بعض", (close) => {
    const body = el("div", {},
      el("div", { class: "field" }, el("label", {}, "الاسم"), el("input", { id: "f_name" })),
      selectOrText("family", "نوع القطعة", FAMILIES),
      selectOrText("device", "الجهاز", DEVICES.filter((d) => d !== "—")),
      el("div", { class: "field" }, el("label", {}, "الماركة"), el("input", { id: "f_brand" })),
      el("div", { class: "field" }, el("label", {}, "المقاس / الرقم"), el("input", { id: "f_spec" })),
      el("div", { class: "grid2" },
        el("div", { class: "field" }, el("label", {}, "الكمية"), el("input", { id: "f_qty", type: "number", inputmode: "numeric" })),
        el("div", { class: "field" }, el("label", {}, "الحد الأدنى"), el("input", { id: "f_min", type: "number", inputmode: "numeric" }))),
      el("div", { class: "grid2" },
        el("div", { class: "field" }, el("label", {}, "سعر الشراء"), el("input", { id: "f_cost", type: "number", inputmode: "decimal" })),
        el("div", { class: "field" }, el("label", {}, "سعر البيع"), el("input", { id: "f_price", type: "number", inputmode: "decimal" }))),
      el("button", { class: "btn primary block", id: "savePart" }, "حفظ وإضافة تانية")
    );
    body.querySelector("#savePart").onclick = async (e) => {
      const name = document.getElementById("f_name").value.trim();
      if (!name) { toast("اكتب اسم الصنف", true); return; }
      e.target.disabled = true;
      try {
        const num = (id) => { const v = document.getElementById("f_" + id).value; return v === "" ? null : Number(v); };
        const data = {
          name, family: val("family"), device: val("device") || "غير محدد",
          brand: document.getElementById("f_brand").value.trim(),
          spec: document.getElementById("f_spec").value.trim(),
          qty: num("qty"), minQty: num("min"), cost: num("cost"), price: num("price"),
          kind, serial: nextSerial(), source: "manual",
          createdAt: serverTimestamp(), createdBy: ME.uid, updatedAt: serverTimestamp()
        };
        const ref = await addDoc(collection(db, "parts"), data);
        PARTS.push({ id: ref.id, ...data });
        await logActivity(ME, kind === "equipment" ? "إضافة معدة" : "إضافة قطعة", name, "");
        toast("اتحفظ: " + name);
        ["name", "brand", "spec", "qty", "min", "cost", "price"].forEach((id) => { const n = document.getElementById("f_" + id); if (n) n.value = ""; });
        e.target.disabled = false;
        redraw();
      } catch (err) { console.error(err); toast("مقدرتش أحفظ: " + (err.message || err), true); e.target.disabled = false; }
    };
    return body;
  });
}

function openEditPart(p, ME, redraw) {
  openSheet("تعديل " + (p.name || ""), "مسلسل " + (serialText(p.serial) || "—"), (close) => {
    const body = el("div", {},
      el("div", { class: "field" }, el("label", {}, "الاسم"), el("input", { id: "f_e_name", value: p.name || "" })),
      selectOrText("e_device", "الجهاز", DEVICES.filter((d) => d !== "—"), p.device),
      selectOrText("e_family", "نوع القطعة", FAMILIES, p.family),
      el("div", { class: "field" }, el("label", {}, "الماركة"), el("input", { id: "f_e_brand", value: p.brand || "" })),
      el("div", { class: "field" }, el("label", {}, "المقاس"), el("input", { id: "f_e_spec", value: p.spec || "" })),
      el("div", { class: "field" }, el("label", {}, "الكمية الجديدة (بتتسجل كتسوية)"), el("input", { id: "f_e_qty", type: "number", value: p.qty ?? "" })),
      el("div", { class: "field" }, el("label", {}, "سبب التسوية"), el("input", { id: "f_e_reason", placeholder: "جرد / تالف / تصحيح" })),
      el("div", { class: "grid2" },
        el("div", { class: "field" }, el("label", {}, "الحد الأدنى"), el("input", { id: "f_e_min", type: "number", value: p.minQty ?? "" })),
        el("div", { class: "field" }, el("label", {}, "سعر الشراء"), el("input", { id: "f_e_cost", type: "number", value: p.cost ?? "" }))),
      el("div", { class: "field" }, el("label", {}, "سعر البيع"), el("input", { id: "f_e_price", type: "number", value: p.price ?? "" })),
      el("button", { class: "btn primary block", onclick: async () => {
        const g = (id) => { const v = document.getElementById("f_" + id).value; return v === "" ? null : Number(v); };
        const before = { ...p };
        const patch = {
          name: document.getElementById("f_e_name").value.trim() || p.name,
          device: val("e_device") || "غير محدد", family: val("e_family"),
          brand: document.getElementById("f_e_brand").value.trim(),
          spec: document.getElementById("f_e_spec").value.trim(),
          minQty: g("e_min"), cost: g("e_cost"), price: g("e_price")
        };
        await editRecord("parts", p.id, before, patch, ME, p.name || p.id,
          ["name", "device", "family", "brand", "spec", "minQty", "cost", "price"]);
        Object.assign(p, patch);
        const qtyRaw = document.getElementById("f_e_qty").value;
        if (qtyRaw !== "" && Number(qtyRaw) !== Number(p.qty ?? 0)) {
          await adjustStock(p, Number(qtyRaw), document.getElementById("f_e_reason").value.trim(), ME);
          p.qty = Number(qtyRaw);
        }
        close(); toast("اتحفظ"); redraw();
      } }, "حفظ")
    );
    return body;
  });
}
