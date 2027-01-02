/* البحث بالصورة — تصوير ملصق الجهاز وقراءة رقم الموديل
   OCR: Tesseract.js (مفتوح المصدر، يشتغل في المتصفح، من غير مفتاح API ومن غير سيرفر مدفوع)
   ممنوع أي تعرّف على الجهاز من شكله — لازم نص على الملصق. */
import { el, openSheet, arNum, toast, arError } from "./ui.js?v=588";
import { loadCore, loadDevicePart } from "./dxdata.js?v=588";

let DATA = null;
async function loadData() {
  if (DATA) return DATA;
  DATA = Object.assign({ components: [], flows: [], modelReferenceValues: [] }, await loadCore());
  return DATA;
}

/* مكوّنات ومسارات الجهاز بتتحمّل وقت الحاجة بس */
async function ensureDeviceData(applianceName) {
  const a = (DATA.appliances || []).find((x) => x.Appliance_Name_AR === applianceName);
  if (!a) return;
  DATA.__loaded = DATA.__loaded || new Set();
  if (DATA.__loaded.has(a.Appliance_ID)) return;
  DATA.__loaded.add(a.Appliance_ID);
  try {
    const j = await loadDevicePart(a.Appliance_ID);
    DATA.modelReferenceValues = (DATA.modelReferenceValues || []).concat(j.modelReferenceValues || []);
    DATA.components = (DATA.components || []).concat(j.components || []);
    DATA.flows = (DATA.flows || []).concat(j.flows || []);
  } catch (e) { DATA.__loaded.delete(a.Appliance_ID); }
}

const CONFUSE = { O: "0", Q: "0", D: "0", I: "1", L: "1", S: "5", B: "8", Z: "2", G: "6", T: "7", A: "4" };
const norm = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const loose = (s) => norm(s).split("").map((ch) => CONFUSE[ch] || ch).join("");

function similarity(a, b) {
  if (!a || !b) return 0;
  const m = a.length, n = b.length;
  const d = Array.from({ length: m + 1 }, (_, i) => [i].concat(Array(n).fill(0)));
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return 1 - d[m][n] / Math.max(m, n);
}

const BRANDS = ["LG", "TOSHIBA", "HAIER", "BEKO", "SAMSUNG", "MIDEA", "FRESH", "WHIRLPOOL", "ELECTROLUX"];

function tokensFrom(text) {
  const t = String(text || "").toUpperCase();
  const out = new Set();
  const re = /[A-Z0-9][A-Z0-9\-\/\.]{4,}/g;
  let m;
  while ((m = re.exec(t))) out.add(m[0]);
  const lines = t.split(/\n/);
  for (const ln of lines) {
    const idx = ln.search(/MODEL|MODEL NO|TYPE|موديل|الطراز/);
    if (idx >= 0) {
      const after = ln.slice(idx).replace(/MODEL|NO|TYPE|موديل|الطراز|[:#.]/g, " ").trim();
      for (const w of after.split(/\s+/)) if (norm(w).length >= 5) out.add(w);
    }
  }
  return [...out];
}

function matchModels(text, models) {
  const toks = tokensFrom(text);
  const hits = [];
  for (const tok of toks) {
    const nt = norm(tok);
    if (nt.length < 5) continue;
    for (const m of models) {
      const nm = norm(m.Model_Number);
      if (!nm) continue;
      if (nm === nt) hits.push({ m, sim: 1, exact: true, tok });
      else if (nm.indexOf(nt) >= 0 || nt.indexOf(nm) >= 0) hits.push({ m, sim: 0.9, exact: false, tok });
      else {
        const s = similarity(loose(nt), loose(nm));
        if (s >= 0.82) hits.push({ m, sim: s, exact: false, tok });
      }
    }
  }
  const best = new Map();
  for (const h of hits) {
    const k = h.m.Model_ID;
    if (!best.has(k) || best.get(k).sim < h.sim) best.set(k, h);
  }
  return [...best.values()].sort((a, b) => b.sim - a.sim).slice(0, 5);
}

function brandOf(text) {
  const t = String(text || "").toUpperCase();
  return BRANDS.filter((b) => t.indexOf(b) >= 0)[0] || "";
}

export async function ocrImage(file, onProgress) {
  const mod = await import("https://cdn.jsdelivr.net/npm/tesseract.js@5.1.0/dist/tesseract.esm.min.js");
  const T = (mod && typeof mod.createWorker === "function") ? mod : ((mod && mod.default) || {});
  const createWorker = T.createWorker;
  if (typeof createWorker !== "function") throw new Error("محرك القراءة مش اتحمل — راجع الاتصال بالإنترنت");
  const worker = await createWorker("eng", 1, {
    logger: (m) => { if (m.status === "recognizing text" && onProgress) onProgress(Math.round((m.progress || 0) * 100)); }
  });
  const { data } = await worker.recognize(file);
  await worker.terminate();
  return data && data.text ? data.text : "";
}

export function shrink(file) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const max = 1100;
      const sc = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL("image/jpeg", 0.7));
    };
    img.onerror = () => resolve("");
    img.src = URL.createObjectURL(file);
  });
}

export async function openScanSheet(ctx) {
  const data = await loadData();
  const state = { busy: false, prog: 0, text: "", hits: [], photo: "", model: null, err: "" };

  openSheet("البحث بالصورة — ملصق الجهاز", "صوّر لوحة البيانات على الجهاز", () => {
    const body = el("div", {});
    const draw = () => {
      const kids = [];
      kids.push(el("div", { class: "card", style: "background:#FFF6E5" },
        el("div", { class: "tiny", style: "font-weight:700" }, "التطبيق بيقرا النص من الملصق بس — مفيش أي تعرّف على الجهاز من شكله."),
        el("div", { class: "tiny", style: "margin-top:4px" }, "لو الصورة مفيهاش نص واضح، التطبيق هيقول كده ومش هيعرض بيانات أي موديل.")));

      const file = el("input", { type: "file", accept: "image/*", capture: "environment" });
      file.addEventListener("change", async (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        state.busy = true; state.err = ""; state.text = ""; state.hits = []; state.model = null; state.prog = 0;
        draw();
        try {
          state.photo = await shrink(f);
          const text = await ocrImage(f, (p) => { state.prog = p; draw(); });
          state.text = text.trim();
          state.hits = state.text ? matchModels(state.text, data.models) : [];
          if (!state.text) state.err = "الصورة مفيهاش نص مقروء — صوّر الملصق أقرب وبإضاءة أحسن.";
          else if (!state.hits.length) state.err = "مش لاقي الموديل في القاعدة — اكتب رقم الموديل أو اختاره يدوي.";
        } catch (err) {
          state.err = arError(err);
        }
        state.busy = false;
        draw();
      });
      kids.push(el("div", { class: "card" },
        el("div", { class: "tiny", style: "font-weight:700" }, "١) صوّر لوحة البيانات"),
        file,
        state.busy ? el("div", { class: "tiny", style: "margin-top:8px" }, "جاري قراءة النص… " + arNum(state.prog) + "%") : null));

      if (state.err) kids.push(el("div", { class: "card", style: "background:#FDE8E8" }, el("div", { class: "tiny", style: "font-weight:700" }, state.err)));

      if (state.text) {
        kids.push(el("div", { class: "card" },
          el("div", { class: "tiny", style: "font-weight:700" }, "٢) النص المقروء من الملصق"),
          el("div", { class: "tiny", style: "margin-top:4px;white-space:pre-wrap" }, state.text.slice(0, 600)),
          brandOf(state.text) ? el("div", { class: "tiny", style: "margin-top:6px" }, "الماركة على الملصق: " + brandOf(state.text)) : null));
      }

      if (state.hits.length) {
        kids.push(el("div", { class: "section-title" }, "٣) أقرب موديلات في القاعدة"));
        for (const h of state.hits) {
          const m = h.m;
          kids.push(el("div", { class: "card" },
            el("div", { class: "row between" },
              el("div", {}, el("h3", {}, m.Brand_Name_EN + " " + m.Model_Number),
                el("div", { class: "tiny" }, m.Appliance_Name_AR + " · " + m.Model_ID)),
              el("span", { class: "pill " + (h.sim >= 0.99 ? "done" : "work") }, h.sim >= 0.99 ? "مطابقة تامة" : "تشابه " + arNum(Math.round(h.sim * 100)) + "%")),
            el("button", { class: "btn primary sm", style: "margin-top:8px", onclick: async () => { state.busy = true; draw(); await ensureDeviceData(m.Appliance_Name_AR); state.busy = false; state.model = m; draw(); } }, "اعرض بيانات الموديل")));
        }
      }

      if (state.model) {
        const m = state.model;
        const refs = (data.modelReferenceValues || []).filter((r) => r.Model_ID === m.Model_ID);
        kids.push(el("div", { class: "section-title" }, "٤) بيانات الموديل"));
        kids.push(el("div", { class: "card" },
          el("h3", {}, m.Brand_Name_EN + " " + m.Model_Number),
          el("div", { class: "tiny", style: "margin-top:4px" }, m.Appliance_Name_AR + " · " + m.Model_ID),
          el("div", { class: "tiny", style: "margin-top:6px" }, "نوع الشحنة: " + (refs.length ? refs[0].Value_Nominal + " (موثق — " + refs[0].Source_Page_or_Section + ")" : "غير موثق لهذا الموديل")),
          el("div", { class: "tiny", style: "margin-top:4px" }, "الكمية بالجرام: " + (() => { const ch = refs.find((r) => /كمية الشحنة/.test(r.Parameter || "")); return ch ? ch.Value_Nominal + " (موثق — " + (ch.Source_Page_or_Section || ch.Source_Document) + ")" : "غير موثقة لهذا الموديل"; })()),
          el("div", { class: "tiny", style: "margin-top:4px" }, "حالة الموديل: " + (m.Model_Status || "غير موثقة"))));
        const comps = (data.components || []).filter((c) => c.Appliance_Name_AR === m.Appliance_Name_AR && c.Typical_Symptoms && c.Typical_Symptoms.indexOf("حسب وظيفة") < 0);
        kids.push(el("div", { class: "card" },
          el("div", { class: "tiny", style: "font-weight:700" }, "بصمات الأعطال المتاحة للجهاز: " + arNum(comps.length) + " مكوّن"),
          el("div", { class: "tiny", style: "margin-top:4px" }, comps.slice(0, 8).map((c) => c.Component_Name_AR).join(" · ") + (comps.length > 8 ? " …" : ""))));
        const flows = (data.flows || []).filter((f) => f.Appliance_Name_AR === m.Appliance_Name_AR);
        kids.push(el("div", { class: "card" },
          el("div", { class: "tiny", style: "font-weight:700" }, "مسارات الأعطال: " + arNum(flows.length)),
          el("div", { class: "tiny", style: "margin-top:4px" }, flows.map((f) => f.Customer_Symptom).slice(0, 6).join(" · "))));
        if (ctx && ctx.wo) {
          kids.push(el("button", { class: "btn primary", style: "width:100%;margin-top:10px", onclick: async () => {
            try {
              const { updateWorkOrder } = await import("./store.js?v=588");
              const dx = Object.assign({}, ctx.wo.diagnostics || {});
              dx.scan = { modelId: m.Model_ID, modelNumber: m.Model_Number, brand: m.Brand_Name_EN, ocrText: state.text.slice(0, 1500), photo: state.photo && state.photo.length < 400000 ? state.photo : "", at: new Date().toISOString(), by: (ctx.ME && (ctx.ME.name || ctx.ME.email)) || "" };
              await updateWorkOrder(ctx.wo.id, { diagnostics: dx }, ctx.ME, "تسجيل ملصق بالصورة");
              toast("اتحفظت صورة الملصق مع أمر الشغل");
            } catch (e) { toast("مش اتسجلت: " + arError(e)); }
          } }, "احفظ الملصق وبيانات الموديل في أمر الشغل"));
        } else {
          kids.push(el("div", { class: "tiny", style: "margin-top:8px" }, "افتح البحث من أمر شغل عشان الصورة تتسجل معاه."));
        }
      }
      body.replaceChildren.apply(body, kids);
    };
    draw();
    return body;
  });
}
