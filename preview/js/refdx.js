/* تشخيص دورة التبريد بالقراءات — ضغط/حرارة/أمبير
   النطاقات كلها من المرجع الاسترشادي للتبريد (electrocare_refrigeration_guide.md):
   استرشادية على مستوى نوع الفريون، مش موثقة لأي موديل.
   ممنوع أي تأكيد نهائي بدون قيمة مرجعية موثقة للموديل بمصدرها. */
import { el, openSheet, arNum, toast, arError } from "./ui.js?v=540";
import { updateWorkOrder } from "./store.js?v=540";

let REF = null;

async function loadRef() {
  if (REF) return REF;
  const r = await fetch("../seed/refrigeration_ref.json?v=540");
  if (!r.ok) { const _e = new Error("data-missing"); _e.code = "data-missing"; throw _e; }
  REF = await r.json();
  return REF;
}

const num = (s) => {
  const m = String(s).replace(/−/g, "-").match(/-?\d+(\.\d+)?/g);
  return m ? m.map(Number) : [];
};

function parseRange(txt) {
  const t = String(txt || "");
  const n = num(t);
  if (n.length < 2) return null;
  const unit = /inHg/.test(t) ? "inHg" : /PSI/i.test(t) ? "PSI" : "";
  return { min: Math.min(n[0], n[1]), max: Math.max(n[0], n[1]), unit, text: t };
}

const REFRIGERANTS = ["R134a", "R600a", "R404a", "R290"];
/* R290: مفيش نطاقات ضغط موثقة في الدليل — الكمية بالجرام فقط استرشادية من بلال */
/* أجهزة التبريد المنزلية: الغالب في السوق المصري R600a من حوالي ٧ سنين (تقدير بلال) — مش توثيق لموديل */
const HOUSEHOLD = ["الثلاجة المنزلية", "الديب فريزر الأفقي", "الفريزر الرأسي"];
const MARKET_NOTE = "الغالب في السوق المصري من حوالي ٧ سنين — تقدير بلال، مش موثق لكل موديل";

function readingsFor(row) {
  return [
    { id: "static", label: "ضغط السكون (والضاغط فاصل تمامًا)", kind: "ضغط", range: parseRange(row.static), hint: row.static },
    { id: "low", label: "ضغط السحب (والضاغط شغال)", kind: "ضغط", range: parseRange(row.low), hint: row.low },
    { id: "high", label: "ضغط الطرد", kind: "ضغط", range: parseRange(row.high), hint: row.high },
    { id: "sh", label: "السوبرهيت على خط السحب", kind: "حرارة", range: { min: 5, max: 11, unit: "°C", text: "5 إلى 11 °C" }, hint: "5 إلى 11 °C" },
    { id: "sc", label: "السبكولينج على خط السائل", kind: "حرارة", range: { min: 5, max: 8, unit: "°C", text: "5 إلى 8 °C" }, hint: "5 إلى 8 °C" },
    { id: "amp", label: "أمبير الضاغط", kind: "أمبير", range: null, hint: "مفيش نطاق موثق — قارن بلوحة موديل الجهاز" },
    { id: "dt", label: "فرق حرارة على الفلتر المجفف (مدخل − مخرج)", kind: "حرارة", range: null, hint: "مفيش نطاق موثق في الدليل — القيمة العالية تدعم السدد" }
  ];
}

function verdictOf(val, range) {
  if (val === "" || val == null || isNaN(Number(val))) return { k: "none", ar: "مش مسجلة" };
  if (!range) return { k: "norange", ar: "مسجلة — مفيش نطاق موثق" };
  const v = Number(val);
  if (v < range.min) return { k: "low", ar: "أقل من الاسترشادي" };
  if (v > range.max) return { k: "high", ar: "أعلى من الاسترشادي" };
  return { k: "ok", ar: "داخل الاسترشادي" };
}

function analyse(rd, v, faults, plateGrams) {
  const g = (id) => v[id] || { k: "none" };
  const val = (id) => (rd[id] === "" || rd[id] == null ? null : Number(rd[id]));
  const has = (id) => val(id) !== null && !isNaN(val(id));
  const fault = (n) => faults.find((f) => f.name.indexOf(n) >= 0) || {};
  const causes = [];
  const push = (name, prob, evidence) => { if (name) causes.push({ name: name, prob: prob, evidence: evidence.filter(Boolean) }); };

  const lowLow = g("low").k === "low", lowHigh = g("low").k === "high", lowOk = g("low").k === "ok";
  const highHigh = g("high").k === "high", highLow = g("high").k === "low", highOk = g("high").k === "ok";
  const shHigh = g("sh").k === "high", shLow = g("sh").k === "low", shOk = g("sh").k === "ok";
  const scHigh = g("sc").k === "high";
  const staticLow = g("static").k === "low";
  const dt = has("dt") ? val("dt") : null;

  if ((staticLow || lowLow) && shHigh) {
    push(fault("نقص شحنة").name, "قوي", ["ضغط السحب أقل من الاسترشادي", "السوبرهيت أعلى من 11°C (جوع المبخر)", staticLow ? "ضغط السكون منخفض" : "", plateGrams ? "الكمية على ملصق الجهاز: " + plateGrams + " جرام — قارنها بالشحنة الفعلية" : ""]);
  }
  if (lowHigh && shLow) {
    push(fault("زائدة").name, "قوي", ["ضغط السحب أعلى من الاسترشادي", "السوبرهيت أقل من 5°C (رجوع سائل)", scHigh ? "السبكولينج أعلى من 8°C" : ""]);
  }
  if (lowLow && highLow) {
    push(fault("سدد كلي").name, "قوي", ["ضغط السحب في السالب/أقل من الاسترشادي", "ضغط الطرد أقل من الاسترشادي (مفيش حمل على الضاغط)"]);
  }
  if (lowLow && shHigh) {
    push(fault("سدد جزئي").name, "متوسط", ["سحب منخفض + سوبرهيت عالي", dt !== null ? "فرق حرارة على الفلتر = " + arNum(dt) + "°C" : "فرق حرارة الفلتر مش مسجل — لو مرتفع يدعم السدد"]);
  }
  if (highLow && lowHigh) {
    push(fault("ضعف كبس").name, "قوي", ["ضغط الطرد أقل من الاسترشادي", "ضغط السحب أعلى من الاسترشادي"]);
  }
  if (highHigh && !lowLow) {
    push(fault("اتساخ المكثف").name, "متوسط", ["ضغط الطرد أعلى من الاسترشادي", lowOk ? "ضغط السحب داخل الاسترشادي" : "ضغط السحب مش داخل الاسترشادي"]);
  }
  if (highHigh && lowHigh && scHigh) {
    push(fault("هواء").name, "متوسط", ["طرد مرتفع + سحب مرتفع", "سبكولينج مرتفع"]);
  }
  if (lowHigh && shLow && !scHigh) {
    push("صمام تمدد/كابلري مفتوح زيادة", "متوسط", ["سحب مرتفع + سوبرهيت منخفض"]);
  }

  const excluded = [];
  if (highOk) excluded.push({ name: fault("اتساخ المكثف").name, why: "ضغط الطرد داخل الاسترشادي" });
  if (!(lowLow || staticLow)) excluded.push({ name: fault("نقص شحنة").name, why: "ضغط السحب/السكون مش منخفض" });
  if (shOk) excluded.push({ name: fault("سدد جزئي").name, why: "السوبرهيت داخل 5–11°C" });
  if (!(highLow && lowHigh)) excluded.push({ name: fault("ضعف كبس").name, why: "مفيش فرق ضغط مقلوب" });

  const missing = ["static", "low", "high", "sh", "sc"].filter((k) => !has(k));
  return { causes: causes, excluded: excluded, missing: missing };
}


function chargeRow(ce, appliance) {
  const rows = (ce && ce.ranges) || [];
  for (const r of rows) if ((r.appliances || []).indexOf(appliance) >= 0) return r;
  return null;
}

function card(kids, node) { kids.push(node); }

export async function openRefFlow(flow, ctx) {
  const ref = await loadRef();
  const table = ref.pressure.table.filter((r) => REFRIGERANTS.indexOf(r.refrigerant) >= 0);
  table.push({ refrigerant: "R290", device: "ثلاجة حديثة — ضغوطها غير موثقة في الدليل", low: "", high: "", static: "" });
  const estimate = HOUSEHOLD.indexOf(flow.Appliance_Name_AR) >= 0;
  const state = { ref: estimate ? "R600a" : null, estimate: estimate, plate: { ref: "", grams: "", model: "" }, saved: "", rd: {}, result: null };
  const normRef = (v) => { const t = String(v || "").toUpperCase().replace(/[\s-]/g, ""); if (!t) return ""; if (t.indexOf("600") >= 0) return "R600a"; if (t.indexOf("134") >= 0) return "R134a"; if (t.indexOf("404") >= 0) return "R404a"; if (t.indexOf("290") >= 0) return "R290"; return ""; };

  openSheet("تشخيص دورة التبريد — قراءات", flow.Flow_ID + " · " + flow.Appliance_Name_AR, () => {
    const body = el("div", {});
    const draw = () => {
      const kids = [];
      const pRef = el("input", { value: state.plate.ref, placeholder: "مثال: R600a" });
      const pGrams = el("input", { value: state.plate.grams, inputmode: "decimal", placeholder: "مثال: 25" });
      const pModel = el("input", { value: state.plate.model, placeholder: "رقم الموديل (اختياري)" });
      pRef.addEventListener("input", (e) => { state.plate.ref = e.target.value; });
      pGrams.addEventListener("input", (e) => { state.plate.grams = e.target.value; });
      pModel.addEventListener("input", (e) => { state.plate.model = e.target.value; });
      const applyPlate = () => {
        const r = normRef(state.plate.ref);
        if (r) { state.ref = r; state.estimate = false; }
        state.result = null;
        draw();
        toast(r ? "اتطبقت مواصفات الملصق: " + r : "نوع الشحنة في الملصق مش مفهوم — اكتب زي R600a");
      };
      card(kids, el("div", { class: "card", style: "background:#E8FBF7" },
        el("h3", {}, "٠) المواصفات المكتوبة على الجهاز"),
        el("div", { class: "tiny", style: "margin-top:4px" }, "اكتب نوع الشحنة والكمية زي ما هما على ملصق الجهاز — اللي بتكتبه هنا هو المرجع للجلسة (من ملصق الجهاز — إدخال الفني)."),
        el("div", { class: "tiny", style: "margin-top:8px;font-weight:700" }, "نوع الشحنة على الملصق"),
        pRef,
        el("div", { class: "tiny", style: "margin-top:8px;font-weight:700" }, "الكمية بالجرام على الملصق"),
        pGrams,
        el("div", { class: "tiny", style: "margin-top:8px;font-weight:700" }, "رقم الموديل على الملصق (اختياري)"),
        pModel,
        el("button", { class: "btn primary sm", style: "margin-top:10px", onclick: applyPlate }, "طبّق مواصفات الملصق"),
        (state.plate.grams || state.plate.ref)
          ? el("div", { class: "tiny", style: "margin-top:6px;font-weight:700;color:#0f7a63" }, "المرجع الحالي: " + (normRef(state.plate.ref) || state.ref) + (state.plate.grams ? " — " + arNum(Number(state.plate.grams) || state.plate.grams) + " جرام" : "") + " (من ملصق الجهاز — إدخال الفني)")
          : null,
        ctx && ctx.wo
          ? el("button", { class: "btn sm", style: "margin-top:8px", onclick: async () => {
              try {
                const dx = Object.assign({}, ctx.wo.diagnostics || {});
                dx.nameplate = { ref: normRef(state.plate.ref) || "", grams: state.plate.grams || "", model: state.plate.model || "", flowId: flow.Flow_ID, appliance: flow.Appliance_Name_AR, at: new Date().toISOString(), by: (ctx.ME && (ctx.ME.name || ctx.ME.email)) || "" };
                await updateWorkOrder(ctx.wo.id, { diagnostics: dx }, ctx.ME, "تسجيل ملصق الجهاز");
                state.saved = "اتحفظ ملصق الجهاز في أمر الشغل";
                draw();
              } catch (e) { toast("مش اتسجل: " + arError(e)); }
            } }, "احفظ الملصق في أمر الشغل")
          : el("div", { class: "tiny", style: "margin-top:6px" }, "افتح المسار من أمر شغل عشان الملصق يتسجل في بياناته."),
        state.saved ? el("div", { class: "tiny", style: "margin-top:6px;font-weight:700;color:#137a52" }, state.saved) : null));

      card(kids, el("div", { class: "card", style: "background:#FFF6E5" },
        el("div", { class: "tiny", style: "font-weight:700" }, "كل النطاقات هنا استرشادية على مستوى نوع الفريون — مش موثقة لأي موديل."),
        el("div", { class: "tiny", style: "margin-top:4px" }, "مفيش تأكيد نهائي للتشخيص من غير قيمة مرجعية موثقة للموديل بمصدرها.")));

      card(kids, el("div", { class: "section-title" }, "١) نوع الشحنة"));
      card(kids, el("div", { class: "card" },
        el("div", { class: "tiny" }, "نوع الشحنة لكل موديل لسه مش موثق — اختار الشحنة المكتوبة على تيكت الجهاز."),
        el("div", { class: "row", style: "gap:8px;margin-top:8px;flex-wrap:wrap" },
          table.map((r) => el("button", {
            class: "chip" + (state.ref === r.refrigerant ? " on" : ""),
            onclick: () => { state.ref = r.refrigerant; state.estimate = false; state.result = null; draw(); }
          }, r.refrigerant + " — " + r.device)))),
        state.estimate
          ? el("div", { class: "tiny", style: "margin-top:8px;color:#9a6200;font-weight:700" }, "محدد مسبقًا كتقدير: R600a — " + MARKET_NOTE + ". حالة الموديل لسه «غير موثق».")
          : null,
        state.ref === "R290"
          ? el("div", { class: "card", style: "background:#FDE8E8;margin-top:8px" },
              el("div", { class: "tiny", style: "font-weight:700" }, "R290 فريون مختلف بضغوط مختلفة — ممنوع استخدام نطاقات ضغط R600a عليه."),
              el("div", { class: "tiny", style: "margin-top:4px" }, "مفيش نطاقات ضغط موثقة لـR290 في الدليل، فالقراءات هتتسجل بدون مقارنة."))
          : null,
        state.plate.grams
          ? el("div", { class: "card", style: "background:#E8FBF7;margin-top:8px" },
              el("div", { class: "tiny", style: "font-weight:700" }, "الكمية من ملصق الجهاز: " + arNum(Number(state.plate.grams) || state.plate.grams) + " جرام — إدخال الفني (المرجع للجلسة)"))
          : null,
        (!state.plate.grams && state.ref === "R600a" && ref.chargeEstimate && chargeRow(ref.chargeEstimate, flow.Appliance_Name_AR))
          ? el("div", { class: "card", style: "background:#FFF6E5;margin-top:8px" },
              el("div", { class: "tiny", style: "font-weight:700" }, chargeRow(ref.chargeEstimate, flow.Appliance_Name_AR).text),
              el("div", { class: "tiny", style: "margin-top:4px" }, "استرشادي فقط — " + ref.chargeEstimate.status + " (تقدير " + ref.chargeEstimate.attributed_to + "، " + ref.chargeEstimate.date + ")."),
              (chargeRow(ref.chargeEstimate, flow.Appliance_Name_AR) || {}).note
                ? el("div", { class: "tiny", style: "margin-top:4px;font-weight:700" }, (chargeRow(ref.chargeEstimate, flow.Appliance_Name_AR) || {}).note)
                : null)
          : null,
        (state.ref === "R290" && ref.chargeEstimate && chargeRow(ref.chargeEstimate, flow.Appliance_Name_AR))
          ? el("div", { class: "card", style: "background:#FFF6E5;margin-top:8px" },
              el("div", { class: "tiny", style: "font-weight:700" }, chargeRow(ref.chargeEstimate, flow.Appliance_Name_AR).text),
              el("div", { class: "tiny", style: "margin-top:4px" }, chargeRow(ref.chargeEstimate, flow.Appliance_Name_AR).note || ""))
          : null);

      if (state.ref) {
        const row = table.filter((r) => r.refrigerant === state.ref)[0];
        const reads = readingsFor(row);
        card(kids, el("div", { class: "section-title" }, "٢) القراءات بالترتيب"));
        for (let i = 0; i < reads.length; i++) {
          const r = reads[i];
          const v = verdictOf(state.rd[r.id], r.range);
          const inp = el("input", { value: state.rd[r.id] == null ? "" : state.rd[r.id], inputmode: "decimal" });
          inp.addEventListener("input", (e) => { state.rd[r.id] = e.target.value; });
          card(kids, el("div", { class: "card" },
            el("div", { class: "row between" },
              el("div", {}, el("h3", {}, arNum(i + 1) + ". " + r.label),
                el("div", { class: "tiny" }, "وضع القياس: " + r.kind)),
              el("span", { class: "pill " + (v.k === "ok" ? "done" : (v.k === "high" || v.k === "low") ? "work" : "") }, v.ar)),
            inp,
            el("div", { class: "tiny", style: "margin-top:6px" }, "الاسترشادي: " + (r.range ? r.range.text : r.hint))));
        }

        const btn = el("button", { class: "btn primary", style: "width:100%;margin-top:12px" }, "تحليل القراءات");
        btn.addEventListener("click", () => {
          const miss = ["static", "low", "high", "sh", "sc"].filter((k) => state.rd[k] === "" || state.rd[k] == null || isNaN(Number(state.rd[k])));
          if (miss.length) { toast("سجّل القراءات الأساسية الأول — ناقص " + arNum(miss.length)); return; }
          const verdicts = {};
          for (const k of Object.keys(state.rd)) {
            const def = reads.filter((x) => x.id === k)[0];
            verdicts[k] = verdictOf(state.rd[k], def ? def.range : null);
          }
          state.result = analyse(state.rd, verdicts, ref.faults, state.plate.grams || "");
          draw();
        });
        card(kids, btn);

        if (state.result) {
          const res = state.result;
          card(kids, el("div", { class: "section-title" }, "٣) النتيجة — احتمالات مرتبة"));
          if (!res.causes.length) card(kids, el("div", { class: "card" }, el("div", { class: "muted" }, "القراءات مش بتدعم أي سبب معروف في المرجع — راجع دقة القراءة وطريقة القياس.")));
          const sorted = res.causes.slice().sort((a, b) => (a.prob === "قوي" ? -1 : 1));
          for (let i = 0; i < sorted.length; i++) {
            const c = sorted[i];
            const f = ref.faults.filter((x) => x.name === c.name)[0] || {};
            card(kids, el("div", { class: "card" },
              el("div", { class: "row between" },
                el("h3", {}, arNum(i + 1) + ". " + c.name),
                el("span", { class: "pill work" }, c.prob === "قوي" ? "احتمال قوي — محتاج تأكيد" : "احتمال — محتاج تأكيد")),
              el("div", { class: "tiny", style: "margin-top:6px" }, "الدليل من قراءاتك: " + c.evidence.join(" · ")),
              f.visual ? el("div", { class: "tiny", style: "margin-top:4px" }, "العلامات المتوقعة: " + f.visual) : null,
              f.action ? el("div", { class: "muted", style: "margin-top:4px" }, "الإجراء من الدليل: " + f.action) : null));
          }
          card(kids, el("div", { class: "section-title" }, "٤) أسباب مستبعدة وسبب الاستبعاد"));
          for (const x of res.excluded) {
            card(kids, el("div", { class: "card" },
              el("div", { class: "row between" }, el("h3", {}, x.name), el("span", { class: "pill done" }, "مستبعد")),
              el("div", { class: "tiny", style: "margin-top:4px" }, "سبب الاستبعاد: " + x.why)));
          }
          if (res.missing.length) card(kids, el("div", { class: "tiny", style: "margin-top:8px" }, "قراءات ناقصة: " + res.missing.join(" · ")));
          card(kids, el("div", { class: "card", style: "background:#F4F7FA;margin-top:10px" },
            el("div", { class: "tiny" }, "نوع الشحنة المستخدم: " + state.ref + (state.estimate ? " (تقدير — غير موثق للموديل)" : " (اختيار الفني)")),
            el("div", { class: "tiny", style: "margin-top:4px" }, "التأكيد النهائي محتاج قيمة مرجعية موثقة للموديل بمصدرها. القيم أعلاه استرشادية على مستوى نوع الفريون فقط.")));
        }
      }
      body.replaceChildren.apply(body, kids);
    };
    draw();
    return body;
  });
}
