/* المراجع الفنية — ترموستات، حاسبة كابيلاري، أداة المكثف، أعطال التكييف، رموز الإلكترونيات، الومضات، والصفحات.
   كل الأرقام من الداتا المستخرجة؛ واللي مش في الداتا بيتقال إنه غير موثق. */
import { el, arNum, openSheet, loadingState, emptyState } from "./ui.js?v=127";

let DATA = null;
async function load() {
  if (DATA) return DATA;
  const r = await fetch("./seed/refs.json?v=127");
  DATA = await r.json();
  return DATA;
}
const strip = (s) => String(s || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const N = (v) => (v === null || v === undefined || v === "" ? null : Number(v));
const norm = (s) => String(s || "").toLowerCase().replace(/[\s\-_.\/]/g, "");
const BLINK_LABEL = { ac_inv: "تكييف إنفرتر", wm_led: "غسالة (ليد)", fridge_inv: "ثلاجة إنفرتر" };
const PROSE_LABEL = {
  ac_circuit_diagrams: "مخططات دوائر التكييف", fridge_terminal_wiring: "أطراف توصيل الثلاجة",
  fridge_test_mode: "تيست مود الثلاجة", pcb_diagrams_ics: "مخططات ومكوّنات الكروت",
  washing_board_wiring_guide: "دليل توصيل كارتة الغسالة", washing_door_lock_terminals: "أطراف لوك باب الغسالة",
  washing_test_mode: "تيست مود الغسالة", washing_wiring_diagrams: "مخططات توصيل الغسالة",
  washing_bearings_seals: "أرقام البلى والأويل سيل",
};
const f1 = (v) => (v === null || !isFinite(v) ? "—" : (Math.round(v * 100) / 100).toString());

function interp(points, t) {
  if (!points || !points.length) return null;
  const ps = points.slice().sort((a, b) => a.t - b.t);
  if (t <= ps[0].t) return ps[0].p;
  if (t >= ps[ps.length - 1].t) return ps[ps.length - 1].p;
  for (let i = 0; i < ps.length - 1; i++) {
    const a = ps[i], b = ps[i + 1];
    if (t >= a.t && t <= b.t) return a.p + ((b.p - a.p) * (t - a.t)) / (b.t - a.t);
  }
  return null;
}

function openThermostat(t) {
  const rows = [
    ["الكود", t.code || "—"], ["الأسماء البديلة", (t.aliases || []).join(" · ") || "—"],
    ["النوع", t.categoryLabel || t.category || "—"], ["عدد الأطراف", t.pins ? arNum(t.pins) : "—"],
    ["وصل الدفء (warmIn / warmOut)", f1(t.warmIn) + "°C / " + f1(t.warmOut) + "°C"],
    ["وصل البرودة (coldIn / coldOut)", f1(t.coldIn) + "°C / " + f1(t.coldOut) + "°C"],
    ["الكابيلاري", t.capillary || "—"], ["المنشأ", t.origin || "—"], ["التركيب", t.mounting || "—"],
  ];
  openSheet("ترموستات: " + (t.code || "—"), t.categoryLabel || "", () => el("div", {},
    el("div", { class: "card" }, ...rows.map(([k, v]) => el("div", { class: "row between", style: "padding:6px 0;border-bottom:1px solid #eef2f6" },
      el("div", { class: "tiny", style: "color:#5c6b7a" }, k),
      el("div", { class: "tiny", style: "font-weight:700;text-align:left;max-width:62%" }, v)))),
    el("div", { class: "section-title" }, "توصيل الأطراف"),
    el("div", { class: "card" }, ...Object.entries(t.wiring || {}).map(([p, txt]) => el("div", { style: "margin-bottom:6px" },
      el("div", { class: "tiny", style: "font-weight:700" }, p.replace("pin", "طرف ")),
      el("div", { class: "tiny" }, txt)))),
    t.tip ? el("div", { class: "card", style: "background:#FFF6E5" }, el("div", { class: "tiny", style: "font-weight:700" }, "ملاحظة فنية"),
      el("div", { class: "tiny", style: "margin-top:4px" }, t.tip)) : null,
    el("div", { class: "section-title" }, "البدائل"),
    el("div", { class: "card" }, el("div", { class: "tiny" }, (t.replacements || []).join(" · ") || "مفيش بدائل مسجلة"))
  ));
}

export async function renderRefs(ME) {
  const page = el("div", { class: "page" }, loadingState());
  const d = await load();
  let tab = "thermo";
  let q = "", cat = "";
  const st = { gas: "R134a", tevap: -20, tcond: 40, btu: "12000", acType: "standard", hp: "1/3 HP" };

  const draw = () => {
    const chips = [["thermo", "الترموستات"], ["cap", "حاسبة الكابيلاري"], ["cond", "أداة المكثف"],
      ["err", "أعطال التكييف"], ["elec", "رموز الإلكترونيات"], ["blink", "الومضات"], ["prose", "صفحات مرجعية"]]
      .map(([k, label]) => el("button", { class: "chip" + (tab === k ? " on" : ""), onclick: () => { tab = k; q = ""; draw(); } }, label));

    let body = el("div", {});
    if (tab === "thermo") {
      const all = d.thermostats || [];
      const cats = [...new Set(all.map((t) => t.categoryLabel).filter(Boolean))];
      const nq = norm(q);
      const rows = all.filter((t) => (!cat || t.categoryLabel === cat) &&
        (!nq || norm(t.code).includes(nq) || (t.aliases || []).some((a) => norm(a).includes(nq))));
      const catSel = el("select", {});
      catSel.append(el("option", { value: "" }, "كل الأنواع (" + arNum(all.length) + ")"));
      for (const c of cats) catSel.append(el("option", { value: c }, c));
      catSel.value = cat;
      catSel.addEventListener("change", (e) => { cat = e.target.value; draw(); });
      body = el("div", {},
        el("div", { class: "search" }, el("input", { placeholder: "اكتب الكود أو أي اسم بديل (VT9، 1102، K59…)", value: q, oninput: (e) => { q = e.target.value; draw(); } })),
        el("div", { style: "margin:8px 0" }, catSel),
        el("div", { class: "tiny" }, arNum(rows.length) + " ترموستات"),
        ...(rows.length ? rows.map((t) => el("button", { class: "card tap block", style: "width:100%;text-align:right", onclick: () => openThermostat(t) },
          el("div", { class: "row between" },
            el("div", {}, el("h3", {}, t.code || "—"),
              el("div", { class: "tiny" }, t.categoryLabel || ""),
              el("div", { class: "tiny", style: "color:#7e8ea1" }, (t.aliases || []).slice(0, 4).join(" · "))),
            el("span", { class: "pill" }, arNum(t.pins || 0) + " طرف"))))
          : [emptyState("مفيش ترموستات بالبحث ده.")]));
    } else if (tab === "cap") {
      const cap = d.capillary || {};
      const gases = Object.keys(cap.thermoDB || {});
      const gasSel = el("select", {});
      for (const g of gases) gasSel.append(el("option", { value: g }, g));
      gasSel.value = st.gas;
      gasSel.addEventListener("change", (e) => { st.gas = e.target.value; draw(); });
      const tev = el("input", { inputmode: "numeric", value: String(st.tevap), oninput: (e) => { st.tevap = Number(e.target.value); draw(); } });
      const tco = el("input", { inputmode: "numeric", value: String(st.tcond), oninput: (e) => { st.tcond = Number(e.target.value); draw(); } });
      const pE = interp((cap.thermoDB || {})[st.gas], st.tevap);
      const pC = interp((cap.thermoDB || {})[st.gas], st.tcond);
      const gas = (cap.gasDB || {})[st.gas] || {};
      const btuSel = el("select", {});
      for (const b of Object.keys(cap.acTable ? cap.acTable.standard : {})) btuSel.append(el("option", { value: b }, arNum(b) + " BTU"));
      btuSel.value = st.btu;
      btuSel.addEventListener("change", (e) => { st.btu = e.target.value; draw(); });
      const typeSel = el("select", {});
      typeSel.append(el("option", { value: "standard" }, "تكييف عادي"));
      typeSel.append(el("option", { value: "inverter" }, "تكييف إنفرتر"));
      typeSel.value = st.acType;
      typeSel.addEventListener("change", (e) => { st.acType = e.target.value; draw(); });
      const acLen = cap.acTable && cap.acTable[st.acType] ? cap.acTable[st.acType][st.btu] : null;

      body = el("div", {},
        el("div", { class: "card" },
          el("div", { class: "tiny", style: "font-weight:700" }, "الغاز"), gasSel,
          el("div", { class: "row", style: "gap:8px;margin-top:8px" },
            el("div", {}, el("div", { class: "tiny", style: "font-weight:700" }, "درجة التبخير °C"), tev),
            el("div", {}, el("div", { class: "tiny", style: "font-weight:700" }, "درجة التكثيف °C"), tco))),
        el("div", { class: "card", style: "border:2px solid #2ED9C3" },
          el("h3", {}, "الضغوط من منحنى الغاز"),
          el("div", { class: "tiny", style: "margin-top:6px" }, "ضغط التبخير عند " + arNum(st.tevap) + "°C: **" + f1(pE) + "** (وحدة المنحنى زي ما هي في المصدر)"),
          el("div", { class: "tiny" }, "ضغط التكثيف عند " + arNum(st.tcond) + "°C: **" + f1(pC) + "**"),
          el("div", { class: "tiny" }, "فرق الضغط: " + f1(pE !== null && pC !== null ? pC - pE : null)),
          el("div", { class: "tiny", style: "margin-top:4px;color:#7e8ea1" }, "القراءة محسوبة بالاستقراء بين نقاط المنحنى المسجلة في الداتا.")),
        el("div", { class: "card" },
          el("div", { class: "tiny", style: "font-weight:700" }, "بيانات الغاز"),
          el("div", { class: "tiny", style: "margin-top:4px" }, "حرارة التبخير الكامنة (hfg): " + f1(gas.hfg)),
          el("div", { class: "tiny" }, "معامل الشحنة (kCharge): " + f1(gas.kCharge) + " · معامل الغاز (wf): " + f1(gas.wf)),
          el("div", { class: "tiny" }, "ضغط التكثيف/التبخير التصميمي: " + f1(gas.pCond) + " / " + f1(gas.pEvap)),
          el("div", { class: "tiny" }, "الزيت: " + (gas.oil || "—")),
          el("div", { class: "tiny" }, "معامل الغاز مقارنة بـ R134a: " + f1((cap.refFactors || {})[st.gas]))),
        el("div", { class: "card", style: "background:#F4F7FA" },
          el("div", { class: "tiny", style: "font-weight:700" }, "طول الكابيلاري للتكييف (من جدول المصدر)"),
          el("div", { class: "row", style: "gap:8px;margin-top:6px" }, btuSel, typeSel),
          el("div", { class: "tiny", style: "margin-top:6px;font-weight:700" }, acLen ? arNum(acLen) + " مم" : "مش مسجل للقدرة دي")),
        el("div", { class: "card" },
          el("div", { class: "tiny", style: "font-weight:700" }, "المقاسات القياسية المتاحة (قطر مم)"),
          el("div", { class: "tiny", style: "margin-top:4px" }, (cap.sizes || []).join(" · ")),
          el("div", { class: "tiny", style: "margin-top:6px;color:#9a6200" }, "اختيار القطر النهائي لثلاجة محتاج جدول المصنع (القدرة + الغاز + الأطوال) — الداتا فيها الضغوط والمقاسات وطول كابيلاري التكييف، ومفيش فيها معادلة تربط الضغط بالقطر.")));
    } else if (tab === "cond") {
      const c = d.condenser || { columns: [], rows: [] };
      const hps = (c.rows || []).map((r) => r[0]);
      const sel = el("select", {});
      for (const h of hps) sel.append(el("option", { value: h }, h));
      sel.value = st.hp && hps.includes(st.hp) ? st.hp : hps[0];
      const row = (c.rows || []).find((r) => r[0] === sel.value) || [];
      sel.addEventListener("change", (e) => { st.hp = e.target.value; draw(); });
      body = el("div", {},
        el("div", { class: "card" }, el("div", { class: "tiny", style: "font-weight:700" }, "اختار قدرة المكثف (HP)"), sel),
        el("div", { class: "card" },
          ...(c.columns || []).map((col, i) => el("div", { class: "row between", style: "padding:6px 0;border-bottom:1px solid #eef2f6" },
            el("div", { class: "tiny", style: "color:#5c6b7a" }, col),
            el("div", { class: "tiny", style: "font-weight:700" }, row[i] === undefined ? "—" : row[i])))),
        el("div", { class: "tiny" }, "الجدول بعد فك دمج العناوين في المصدر — ٩ عناوين مقابل ٩ قيم."));
    } else if (tab === "err") {
      const rows = (d.errors || []).filter((e) => !q || (e.code + " " + e.title + " " + e.unit).toLowerCase().includes(q.toLowerCase()));
      body = el("div", {},
        el("div", { class: "search" }, el("input", { placeholder: "دوّر بكود أو عطل", value: q, oninput: (e) => { q = e.target.value; draw(); } })),
        ...(rows.length ? rows.map((e) => el("button", { class: "card tap block", style: "width:100%;text-align:right", onclick: () => openSheet("عطل " + e.code, e.unit || "", () => el("div", {},
          el("div", { class: "card" }, el("h3", {}, e.title || e.code),
            el("div", { class: "tiny", style: "margin-top:4px" }, "الكود: " + (e.code || "—") + " · " + (e.tech || "") + " · " + (e.shape || ""))),
          el("div", { class: "card" }, el("div", { class: "tiny", style: "font-weight:700" }, "التشخيص والفحص"),
            el("div", { class: "muted", style: "margin-top:6px" }, strip(e.desc))),
          e.specs ? el("div", { class: "card", style: "background:#F4F7FA" },
            el("div", { class: "tiny", style: "font-weight:700" }, "مواصفات/قراءات مذكورة"),
            el("div", { class: "tiny", style: "margin-top:4px" }, e.specs)) : null,
          el("div", { class: "card" }, el("div", { class: "tiny", style: "font-weight:700" }, "الماركات"),
            el("div", { class: "tiny", style: "margin-top:4px" }, String(e.brand || "").split(",").filter(Boolean).join(" · ")))
        )) },
          el("div", { class: "row between" },
            el("div", {}, el("h3", {}, (e.code || "—") + " · " + (e.title || "")),
              el("div", { class: "tiny" }, [e.unit, e.tech].filter(Boolean).join(" · "))),
            el("span", { class: "pill" }, "تفاصيل"))))
          : [emptyState("مفيش عطل بالبحث ده.")]));
    } else if (tab === "elec") {
      const rows = (d.electronics || []).filter((x) => !q || ((x.ar || "") + " " + (x.en || "") + " " + (x.codes || []).join(" ") + " " + (x.kw || "")).toLowerCase().includes(q.toLowerCase()));
      body = el("div", {},
        el("div", { class: "search" }, el("input", { placeholder: "دوّر باسم المكوّن أو الكود (R, C, IC…)", value: q, oninput: (e) => { q = e.target.value; draw(); } })),
        el("div", { class: "tiny", style: "margin:6px 0" }, arNum(rows.length) + " مكوّن"),
        ...(rows.length ? rows.map((x) => el("div", { class: "card" },
          el("div", { class: "row between" },
            el("div", {}, el("h3", {}, x.ar || x.en || "—"),
              el("div", { class: "tiny" }, [x.en, (x.codes || []).join(" / ")].filter(Boolean).join(" · "))),
            el("span", { class: "pill" }, (x.codes || [])[0] || "—")),
          x.d ? el("div", { class: "muted", style: "margin-top:6px" }, x.d) : null))
          : [emptyState("مفيش مكوّن بالبحث ده.")]));
    } else if (tab === "blink") {
      body = el("div", {}, ...Object.entries(d.blink || {}).map(([dev, nodes]) => el("div", {},
        el("div", { class: "section-title" }, BLINK_LABEL[dev] || dev),
        ...Object.entries(nodes).map(([n, txt]) => el("div", { class: "card" },
          el("div", { class: "row between" }, el("h3", {}, arNum(n) + " ومضة"), el("span", { class: "pill" }, "كود")),
          el("div", { class: "muted", style: "margin-top:6px" }, txt))))));
    } else {
      body = el("div", {}, ...Object.entries(d.prose || {}).map(([k, v]) => el("button", {
        class: "card tap block", style: "width:100%;text-align:right",
        onclick: () => openSheet(PROSE_LABEL[k.replace(".html", "")] || k, "مرجع", () => el("div", {},
          el("div", { class: "card" }, el("div", { class: "muted", style: "white-space:pre-wrap;line-height:1.7" }, strip(v.text) || "النص فاضي في المصدر.")))),
      }, el("h3", {}, PROSE_LABEL[k.replace(".html", "")] || k),
        el("div", { class: "tiny" }, arNum((v.text || "").length) + " حرف"))));
    }

    page.replaceChildren(
      el("button", { class: "back", onclick: () => location.hash = "#/dx" }, "→ رجوع للمكتبة"),
      el("h2", { class: "title" }, "المراجع الفنية"),
      el("div", { class: "subtitle" }, arNum((d.thermostats || []).length) + " ترموستات · " + arNum(Object.keys(d.capillary && d.capillary.thermoDB || {}).length) + " غاز · " + arNum((d.condenser && d.condenser.rows || []).length) + " مقاس مكثف · " + arNum((d.errors || []).length) + " عطل تكييف · " + arNum((d.electronics || []).length) + " رمز إلكتروني · " + arNum(Object.keys(d.prose || {}).length) + " صفحة"),
      el("div", { class: "chips" }, ...chips),
      body,
      el("div", { class: "tiny", style: "margin-top:12px" }, "المصدر: " + (d.source || "—"))
    );
  };
  draw();
  return page;
}
