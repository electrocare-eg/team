/* كتالوج الأجهزة + استيراد الحجوزات من الشيت */
import { el, arNum, emptyState, loadingState, toast } from "./ui.js?v=prev15";
import { importSheetBookings, listBookings } from "./store.js?v=prev15";
import { buildRenumberPlan, loadAllBookings, renumberBookings, ORDER_SEQ_START } from "./renumber.js?v=prev15";

export async function renderCatalog() {
  const page = el("div", { class: "page" }, loadingState());
  const [dx, parts] = await Promise.all([
    fetch("../seed/diagnosis.json?v=prev15").then((r) => r.json()).catch(() => null),
    fetch("../seed/parts.json?v=prev15").then((r) => r.json()).catch(() => null)
  ]);
  if (!dx) { page.replaceChildren(emptyState("قاعدة التشخيص مش متاحة.")); return page; }
  const comps = dx.components || [];
  const flows = dx.flows || [];
  const brands = dx.brands || [];
  const partsList = Array.isArray(parts) ? parts : (parts && parts.parts) || [];
  const rows = (dx.appliances || []).map((a) => {
    const name = a.Appliance_Name_AR;
    const cs = comps.filter((c) => c.Appliance_Name_AR === name);
    const real = cs.filter((c) => c.Typical_Symptoms && c.Typical_Symptoms.indexOf("حسب وظيفة") < 0).length;
    const fl = flows.filter((f) => f.Appliance_Name_AR === name).length;
    const ba = dx.brandAppliances || [];
    const br = ba.filter((b) => (b.Appliance_Name_AR || "") === name).length;
    return { name, comps: cs.length, real, flows: fl, brands: br, family: a.Appliance_Family || "" };
  }).sort((x, y) => y.comps - x.comps);

  page.replaceChildren(
    el("h2", { class: "title" }, "كتالوج الأجهزة"),
    el("div", { class: "subtitle" }, arNum(rows.length) + " جهاز · " + arNum(comps.length) + " مكوّن · " + arNum(partsList.length) + " قطعة غيار"),
    el("div", { class: "tiny", style: "margin-bottom:8px" }, "«بصمة موثقة» = المكوّن عنده أعراض عطل حقيقية معتمدة. اللي عليه ٠ لسه محتاج بصمة."),
    ...rows.map((r) => el("div", { class: "card tap", onclick: () => location.hash = "#/dx/" + encodeURIComponent(r.name) },
      el("div", { class: "row between" },
        el("div", {}, el("h3", {}, r.name), el("div", { class: "tiny" }, r.family || "")),
        el("span", { class: "pill " + (r.real === r.comps && r.comps ? "done" : "work") }, arNum(r.real) + "/" + arNum(r.comps))),
      el("div", { class: "tiny", style: "margin-top:6px" }, "مسارات: " + arNum(r.flows) + " · ماركات مرتبطة: " + arNum(r.brands))))
  );
  return page;
}

export async function renderImport(ME) {
  const page = el("div", { class: "page" }, loadingState());
  const existing = await listBookings(500).catch(() => []);
  let seed = null;
  let seedErr = "";
  try {
    const r = await fetch("../seed/bookings.json?x=" + Date.now());
    if (!r.ok) seedErr = "الملف مش موجود على السيرفر (" + r.status + ")";
    else seed = await r.json();
  } catch (e) { seedErr = "تعذر تحميل الملف"; }

  const bkey = (code, phone) => String(code || "") + "|" + String(phone || "").replace(/\D/g, "");
  const have = new Set(existing.map((b) => bkey(b.orderCode, b.phone)).filter((k) => k !== "|"));
  // أكواد قديمة اتشالت بعد إعادة الترقيم — بتتعرض «كود قديم» ومش بتتستورد
  const retired = new Set();
  for (const b of existing) for (const h of (b.codeHistory || [])) if (h && h.from) retired.add(String(h.from));
  const rows = Array.isArray(seed) ? seed : [];
  const isOld = (r) => retired.has(String(r.orderCode || ""));
  const fresh = rows.filter((r) => r.orderCode && !isOld(r) && !have.has(bkey(r.orderCode, r.phone)));
  const oldCount = rows.filter(isOld).length;

  const kids = [
    el("h2", { class: "title" }, "استيراد الحجوزات من الشيت"),
    el("div", { class: "subtitle" }, "الحجوزات الحالية في التطبيق: " + arNum(existing.length))
  ];
  if (!seed) {
    kids.push(el("div", { class: "card", style: "background:#FDE8E8" },
      el("div", { class: "tiny", style: "font-weight:700" }, "ملف الحجوزات (seed/bookings.json) مش موجود — " + seedErr),
      el("div", { class: "tiny", style: "margin-top:4px" }, "الاستيراد بيقرا الحجوزات من الملف ده. محتاج تصدير الشيت أو ملف الـ٨ حجوزات الأول، وبعدها الاستيراد هيشتغل من غير أي إدخال يدوي.")));
  } else {
    kids.push(el("div", { class: "card" },
      el("div", { class: "tiny", style: "font-weight:700" }, "في الملف: " + arNum(rows.length) + " حجز · جديد للاستيراد: " + arNum(fresh.length)),
      oldCount ? el("div", { class: "tiny", style: "margin-top:4px" }, arNum(oldCount) + " صف بكود قديم (قبل إعادة الترقيم) — بيتخطى تلقائيًا ومش بيتضاف تاني") : null));
    kids.push(el("div", {}, rows.slice(0, 40).map((r) => el("div", { class: "card" },
      el("div", { class: "row between" },
        el("div", {}, el("h3", {}, r.name || "—"), el("div", { class: "tiny" }, (r.orderCode || "") + " · " + (r.phone || ""))),
        el("span", { class: "pill " + (isOld(r) || have.has(bkey(r.orderCode, r.phone)) ? "done" : "work") }, isOld(r) ? "كود قديم" : (have.has(bkey(r.orderCode, r.phone)) ? "موجود" : "جديد"))),
      el("div", { class: "tiny", style: "margin-top:4px" }, [r.device, r.city, r.village].filter(Boolean).join(" · "))))));
    kids.push(el("button", { class: "btn primary", style: "width:100%;margin-top:10px", onclick: async () => {
      try { const n = await importSheetBookings(ME); toast("اتضاف " + n + " حجز"); location.hash = "#/bookings"; }
      catch (e) { toast("الاستيراد فشل: " + (e && e.message ? e.message : "خطأ")); }
    } }, "استورد " + arNum(fresh.length) + " حجز جديد"));
  }
  page.replaceChildren(...kids);
  return page;
}

/* إعادة ترقيم الحجوزات — قرار بلال: الترقيم يبدأ من ٨٤٧ */
export async function renderRenumber(ME) {
  const page = el("div", { class: "page" }, loadingState());
  if (ME.role !== "admin") { page.replaceChildren(emptyState("إعادة الترقيم للمدير بس.")); return page; }
  const bookings = await loadAllBookings(500).catch(() => []);
  const { plan, lastSeq, duplicates } = buildRenumberPlan(bookings, ORDER_SEQ_START);
  let armed = false;
  const result = el("div", {});

  const btn = el("button", { class: "btn primary", style: "width:100%;margin-top:10px", onclick: async () => {
    if (!armed) { armed = true; btn.textContent = "متأكد؟ دوس تاني والترقيم هيتنفذ"; btn.style.background = "#B42318"; return; }
    btn.disabled = true; btn.textContent = "بيترقم...";
    try {
      const r = await renumberBookings(ME, ORDER_SEQ_START, false);
      result.replaceChildren(el("div", { class: "card", style: "background:#E7F8F4" },
        el("h3", {}, "تم الترقيم"),
        el("div", { class: "tiny", style: "margin-top:4px" },
          "اترقم " + arNum(r.moved) + " حجز · الأكواد " + arNum(r.start) + " ← " + arNum(r.lastSeq) +
          " · أوامر شغل اتحدثت: " + arNum(r.woTouched) + " · تكرار: " + arNum(r.duplicates)),
        el("div", { class: "tiny", style: "margin-top:6px" }, r.codes.map((c) => c.code).join(" · "))));
      btn.textContent = "تم"; btn.style.background = "#0E7C66";
      toast("الترقيم خلص — " + r.moved + " حجز");
    } catch (e) {
      btn.disabled = false; armed = false; btn.textContent = "نفّذ إعادة الترقيم"; btn.style.background = "";
      toast("فشل: " + (e && e.message ? e.message : "خطأ"));
    }
  } }, "نفّذ إعادة الترقيم");

  page.replaceChildren(
    el("h2", { class: "title" }, "إعادة ترقيم الحجوزات"),
    el("div", { class: "subtitle" }, arNum(bookings.length) + " حجز · الترقيم الجديد من " + arNum(ORDER_SEQ_START) + " لـ " + arNum(lastSeq)),
    el("div", { class: "tiny", style: "margin-bottom:8px" }, "الكود القديم بيتشال من العرض ويتحفظ في ملاحظة داخلية على الحجز (codeHistory). الشيت مش بيتلمس. العداد هيكمل من " + arNum(lastSeq + 1) + "."),
    el("div", { class: "card row between" },
      el("div", { class: "tiny", style: "font-weight:700" }, "فحص التكرار"),
      el("span", { class: "pill " + (duplicates ? "work" : "done") }, duplicates ? "فيه " + arNum(duplicates) + " تكرار" : "مفيش تكرار")),
    ...plan.map((p) => el("div", { class: "card" },
      el("div", { class: "row between" },
        el("div", {}, el("h3", {}, p.name || "—"), el("div", { class: "tiny" }, (p.phone || "") + " · " + (p.device || ""))),
        el("div", { class: "tiny", style: "text-align:left" }, (p.from || "بدون") + " ← " + p.to)))),
    btn, result
  );
  return page;
}
