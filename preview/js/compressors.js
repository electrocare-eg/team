/* دليل الضواغط — ٩٥٩٩ ضاغط من داتا مستخرجة، بحث بالموديل + فلاتر + صفحة ضاغط + بدائل.
   البدائل محسوبة من نفس الداتا (نفس الفريون والتطبيق وكاباسيتي ±١٠٪) — مش توصية مصنع. */
import { el, arNum, openSheet, loadingState, emptyState, appbar } from "./ui.js?v=562";

let DATA = null;
async function load() {
  if (DATA) return DATA;
  const r = await fetch("../seed/compressors.json?v=562");
  if (!r.ok) { const _e = new Error("data-missing"); _e.code = "data-missing"; throw _e; }
  DATA = await r.json();
  return DATA;
}
const norm = (s) => String(s || "").toUpperCase().replace(/[\s\-_.\/]/g, "");
const num = (v) => (v === null || v === undefined || v === "" ? null : Number(v));
const show = (v, unit) => (v === null || v === undefined || v === "" ? "—" : arNum(v) + (unit ? " " + unit : ""));
const APP_LABEL = { LBP: "LBP — تبريد منخفض", MBP: "MBP — تبريد متوسط", HBP: "HBP — تبريد عالي", AC: "AC — تكييف", CBP: "CBP — تجاري" };

function altCandidates(c, all) {
  const base = num(c.btu);
  if (!base) return [];
  return all
    .filter((x) => x !== c && x.ref && c.ref && x.ref === c.ref && (x.at || []).some((t) => (c.at || []).includes(t)))
    .map((x) => ({ x, d: Math.abs((num(x.btu) || 0) - base), ratio: (num(x.btu) || 0) / base }))
    .filter((o) => o.ratio >= 0.9 && o.ratio <= 1.1)
    .sort((a, b) => a.d - b.d)
    .slice(0, 5)
    .map((o) => o.x);
}

function specRows(c) {
  const rows = [
    ["الموديل", c.m || "—"],
    ["الماركة", c.b + (c.br && c.br !== c.b ? " (" + c.br + ")" : "")],
    ["الحصان (HP)", show(c.hp)],
    ["القدرة (W)", show(c.w, "W")],
    ["التردد", show(c.f, "Hz")],
    ["تيار التشغيل RLA", show(c.a, "A")],
    ["إزاحة (cc)", show(c.cc, "cc")],
    ["سعة التبريد BTU", show(c.btu, "BTU")],
    ["سعة التبريد kcal", show(c.kcal, "kcal")],
    ["سعة عند -23°C", show(c.w23, "W")],
    ["سعة عند -5°C", show(c.w5, "W")],
    ["سعة عند +7°C", show(c.w7, "W")],
    ["التطبيق", c.app || "—"],
    ["الفريون", c.ref || "—"],
    ["زيت (cm³)", show(c.oil, "cm³")],
    ["الكابستور", c.cap || "—"],
    ["ملاحظات", c.n || "—"],
  ];
  return rows;
}

function openCompressor(c, all) {
  const alts = altCandidates(c, all);
  openSheet("ضاغط: " + (c.m || "—"), (c.b || "") + " · " + (c.ref || "فريون غير محدد"), () => el("div", {},
    el("div", { class: "card" },
      el("div", { class: "row between" },
        el("h3", {}, c.m || "—"),
        el("span", { class: "pill" }, c.b || "—")),
      el("div", { class: "tiny", style: "margin-top:4px" }, [c.ref, c.app].filter(Boolean).join(" · "))),
    el("div", { class: "card" },
      ...specRows(c).map(([k, v]) => el("div", { class: "row between", style: "padding:6px 0;border-bottom:1px solid #eef2f6" },
        el("div", { class: "tiny", style: "color:#5c6b7a" }, k),
        el("div", { class: "tiny", style: "font-weight:700;text-align:left;max-width:60%" }, v)))),
    el("div", { class: "section-title" }, "البدائل (أقرب ٥)"),
    el("div", { class: "card", style: "background:#FFF6E5" },
      el("div", { class: "tiny" }, "محسوبة من نفس الداتا: نفس الفريون + نفس التطبيق + كاباسيتي BTU في حدود ±١٠٪، مرتبة بالأقرب. ده ترشيح هندسي مش توصية مصنع — راجع أبعاد ووصلات وزيت الموديل قبل التركيب.")),
    ...(alts.length ? alts.map((x) => el("div", { class: "card tap", onclick: () => openCompressor(x, all) },
      el("div", { class: "row between" },
        el("div", {}, el("h3", {}, x.m || "—"),
          el("div", { class: "tiny" }, x.b + " · " + (x.ref || "—") + " · " + (x.app || "—"))),
        el("div", { style: "text-align:left" },
          el("div", { class: "tiny", style: "font-weight:700" }, arNum(x.btu) + " BTU"),
          el("div", { class: "tiny", style: "color:#9a6200" }, (num(x.btu) >= num(c.btu) ? "+" : "") + arNum(Math.round(((num(x.btu) - num(c.btu)) / num(c.btu)) * 100)) + "%")))))
      : [el("div", { class: "card" }, el("div", { class: "muted" }, "مفيش بدائل مطابقة في الداتا للضاغط ده."))]),
    el("div", { class: "tiny", style: "margin-top:10px" }, "المصدر: " + ((DATA && DATA.source) || "داتا الضواغط المستخرجة"))
  ));
}

export async function renderCompressors(ME) {
  const page = el("div", { class: "page" }, loadingState());
  const d = await load();
  const all = d.compressors || [];
  const brands = [...new Set(all.map((c) => c.b).filter(Boolean))].sort();
  const refs = [...new Set(all.map((c) => c.ref).filter(Boolean))].sort();
  const state = { q: "", brand: "", ref: "", app: "", min: "", max: "" };

  const draw = () => {
    const q = norm(state.q);
    const min = state.min === "" ? null : Number(state.min);
    const max = state.max === "" ? null : Number(state.max);
    let rows = all;
    if (q) rows = rows.filter((c) => norm(c.m).includes(q));
    if (state.brand) rows = rows.filter((c) => c.b === state.brand);
    if (state.ref) rows = rows.filter((c) => c.ref === state.ref);
    if (state.app) rows = rows.filter((c) => (c.at || []).includes(state.app));
    if (min !== null) rows = rows.filter((c) => num(c.btu) !== null && num(c.btu) >= min);
    if (max !== null) rows = rows.filter((c) => num(c.btu) !== null && num(c.btu) <= max);

    const brandSel = el("select", { class: "sel-field" });
    brandSel.append(el("option", { value: "" }, "كل الماركات"));
    for (const b of brands) brandSel.append(el("option", { value: b }, b));
    brandSel.value = state.brand;
    brandSel.addEventListener("change", (e) => { state.brand = e.target.value; draw(); });

    const refSel = el("select", { class: "sel-field" });
    refSel.append(el("option", { value: "" }, "كل الفريونات"));
    for (const r of refs) refSel.append(el("option", { value: r }, r));
    refSel.value = state.ref;
    refSel.addEventListener("change", (e) => { state.ref = e.target.value; draw(); });

    const chips = ["", "LBP", "MBP", "HBP", "AC"].map((k) => el("button", {
      class: "chip" + (state.app === k ? " on" : ""),
      onclick: () => { state.app = k; draw(); },
    }, k || "كل التطبيقات"));

    const activeFilters = () => [state.brand, state.ref, state.min !== "" || state.max !== "" ? "1" : ""].filter(Boolean).length;

    const openFilters = () => {
      const brandSel = el("select", { class: "sel-field" });
      brandSel.append(el("option", { value: "" }, "كل الماركات"));
      for (const b of brands) brandSel.append(el("option", { value: b }, b));
      brandSel.value = state.brand;
      const refSel = el("select", { class: "sel-field" });
      refSel.append(el("option", { value: "" }, "كل الفريونات"));
      for (const r of refs) refSel.append(el("option", { value: r }, r));
      refSel.value = state.ref;
      const minI = el("input", { class: "sel-field", placeholder: "من", inputmode: "numeric", value: state.min });
      const maxI = el("input", { class: "sel-field", placeholder: "إلى", inputmode: "numeric", value: state.max });
      const close = openSheet("تصفية", "الفلاتر بتتطبق على القايمة", () => el("div", {},
        el("div", { class: "tiny", style: "font-weight:700" }, "الماركة"), brandSel,
        el("div", { class: "tiny", style: "margin-top:10px;font-weight:700" }, "الفريون"), refSel,
        el("div", { class: "tiny", style: "margin-top:10px;font-weight:700" }, "مدى الكاباسيتي BTU"),
        el("div", { class: "row", style: "gap:8px;margin-top:4px" }, minI, maxI),
        el("button", { class: "btn primary block", style: "margin-top:14px", onclick: () => {
          state.brand = brandSel.value; state.ref = refSel.value;
          state.min = minI.value; state.max = maxI.value;
          close(); draw();
        } }, "طبّق"),
        el("button", { class: "btn ghost block", style: "margin-top:8px", onclick: () => {
          state.brand = ""; state.ref = ""; state.min = ""; state.max = "";
          close(); draw();
        } }, "امسح الفلاتر")));
    };

    page.replaceChildren(
      appbar("دليل الضواغط", "#/more"),
      el("div", { class: "search" }, el("input", {
        placeholder: "اكتب الموديل (مثال: B22H)", value: state.q,
        oninput: (e) => { state.q = e.target.value; draw(); },
      })),
      el("div", { class: "chips", style: "margin:8px 0 6px;flex-wrap:wrap;overflow:visible;row-gap:6px" }, ...chips),
      el("div", { class: "row", style: "margin-bottom:6px" },
        el("button", { class: "btn ghost sm", onclick: openFilters }, activeFilters() ? "تصفية (" + arNum(activeFilters()) + ")" : "تصفية")),
      el("div", { class: "tiny", style: "margin:6px 0" }, arNum(rows.length) + " نتيجة" + (rows.length > 60 ? " — بيظهر أول ٦٠" : "")),
      el("div", {}, ...(rows.length ? rows.slice(0, 60).map((c) => el("button", { class: "card tap block", style: "width:100%;text-align:right", onclick: () => openCompressor(c, all) },
        el("div", { class: "row between" },
          el("div", {},
            el("h3", {}, c.m || "—"),
            el("div", { class: "tiny" }, [c.b, c.ref, c.app].filter(Boolean).join(" · ")),
            el("div", { class: "tiny", style: "color:#7e8ea1" }, [c.cc ? arNum(c.cc) + " cc" : "", c.hp ? arNum(c.hp) + " HP" : ""].filter(Boolean).join(" · "))),
          el("span", { class: "pill " + ((c.at || []).length ? "done" : "") }, c.btu ? arNum(c.btu) + " BTU" : "—"))))
        : [emptyState("مفيش ضاغط مطابق — جرّب موديل تاني أو شيل الفلاتر.")]))
    );
  };
  draw();
  return page;
}
