/* أرشيف لوحات المواصفات (صور) — الصور بتتخزن في درايف، واللينك بيتخزن مع بيانات الموديل.
   قاعدة التخزين: Firestore ← settings/np_<Model_ID> (قواعد المشروع بتسمح بالكتابة على settings).
   ممنوع الكتابة فوق لوحة قديمة — كل لوحة سطر مستقل. القيم الفاضية بتظهر «غير موثقة». */
import { db, doc, getDoc, setDoc, serverTimestamp } from "./fb.js?v=prev15";
import { el, toast, arNum, openSheet } from "./ui.js?v=prev15";
import { logActivity } from "./store.js?v=prev15";
import { ocrImage, shrink } from "./ocr.js?v=prev15";
import { DEFAULT_ENDPOINT } from "./sync.js?v=prev15";

const EMPTY = "غير موثقة";

/* فولدر درايف «لوحات المواصفات» جوه فولدر إلكتروكير — مفتوح باللينك (قراءة بس) */
export const NAMEPLATE_FOLDER_ID = "1vRZTjuRA093VwliijqnlB9GMI5135uUC";
export const NAMEPLATE_FOLDER_URL = "https://drive.google.com/drive/folders/" + NAMEPLATE_FOLDER_ID;

const docId = (modelId) => "np_" + String(modelId || "unknown").replace(/[^A-Za-z0-9_-]/g, "_");

const PLATE_FIELDS = [
  { k: "model", ar: "رقم الموديل على اللوحة" },
  { k: "refrigerant", ar: "نوع الشحنة" },
  { k: "chargeGrams", ar: "شحنة الشحنة (جرام)" },
  { k: "voltage", ar: "الجهد" },
  { k: "power", ar: "القدرة" }
];

export async function loadNameplates(modelId) {
  let items = [];
  try {
    const s = await getDoc(doc(db, "settings", docId(modelId)));
    if (s.exists()) {
      const d = s.data() || {};
      items = Array.isArray(d.items) ? d.items : [];
    }
  } catch (e) { console.warn("nameplates", e); }
  return items.slice().sort((a, b) => String(b.shotDate || b.addedAt || "").localeCompare(String(a.shotDate || a.addedAt || "")));
}

export async function addNameplate(modelId, entry, user) {
  const ref = doc(db, "settings", docId(modelId));
  const s = await getDoc(ref).catch(() => null);
  const items = (s && s.exists() && Array.isArray(s.data().items)) ? s.data().items.slice() : [];
  const item = {
    id: "np_" + Date.now().toString(36),
    driveLink: String(entry.driveLink || "").trim(),
    shotDate: entry.shotDate || new Date().toISOString().slice(0, 10),
    plate: entry.plate || {},
    note: entry.note || "",
    ocrFields: Array.isArray(entry.ocrFields) ? entry.ocrFields : [],
    ocrText: entry.ocrText || "",
    addedAt: new Date().toISOString(),
    addedBy: user?.name || user?.email || ""
  };
  items.push(item);
  await setDoc(ref, { kind: "nameplate_archive", modelId, folder: NAMEPLATE_FOLDER_URL, items,
    updatedAt: serverTimestamp(), updatedBy: user?.uid || null }, { merge: true });
  await logActivity(user, "إضافة لوحة مواصفات", modelId,
    [item.plate.model, item.plate.refrigerant, item.shotDate].filter(Boolean).join(" · "));
  return item;
}

/** تعارض = لوحتين لنفس الموديل بيقولوا قيم مختلفة في نفس الخانة */
export function findConflicts(items) {
  const out = [];
  for (const f of PLATE_FIELDS) {
    const vals = items.map((i) => ({ v: String((i.plate && i.plate[f.k]) || "").trim(), date: i.shotDate || "", by: i.addedBy || "" }))
      .filter((x) => x.v);
    const distinct = [...new Set(vals.map((x) => x.v))];
    if (distinct.length > 1) out.push({ ar: f.ar, values: vals });
  }
  return out;
}

/* ---------- الرفع على درايف عن طريق Apps Script (action: uploadNameplate) ---------- */
async function uploadConfig() {
  try {
    const s = await getDoc(doc(db, "settings", "sync"));
    const d = s.exists() ? s.data() : {};
    return { endpoint: d.endpoint || DEFAULT_ENDPOINT, token: d.token || "" };
  } catch (e) { return { endpoint: DEFAULT_ENDPOINT, token: "" }; }
}

export async function uploadNameplatePhoto(file, modelId) {
  const cfg = await uploadConfig();
  if (!cfg.token) throw new Error("مفتاح المزامنة مش متسجل — اكتبه من إعدادات المزامنة الأول");
  const dataUrl = await shrink(file);
  if (!dataUrl) throw new Error("الصورة مش مقروءة");
  const base64 = String(dataUrl).split(",")[1] || "";
  const name = modelId + "_" + new Date().toISOString().slice(0, 10) + ".jpg";
  const res = await fetch(cfg.endpoint, {
    method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action: "uploadNameplate", token: cfg.token, name, mimeType: "image/jpeg", base64 })
  });
  const txt = await res.text();
  let out;
  try { out = JSON.parse(txt); } catch { throw new Error("رد غير مفهوم من السكربت"); }
  if (!out || out.ok !== true) throw new Error((out && out.error) || "الرفع فشل");
  return { link: out.link || out.url, name: out.name || name, id: out.id || "" };
}

/* ---------- قراءة القيم من الصورة (OCR) — القيمة اللي مش مقروءة تفضل فاضية ---------- */
export function parsePlateText(text, fallbackModel) {
  const t = String(text || "");
  const out = { values: {}, read: [] };
  const ref = t.match(/R\s*-?\s*(\d{2,3})\s*([a-zA-Z]{0,3})/);
  if (ref) {
    const num = ref[1], suf = String(ref[2] || "").toLowerCase();
    out.values.refrigerant = "R" + num + suf;
    out.read.push("refrigerant");
  }
  const gram = t.match(/(\d{2,4})\s*(?:g|gr|gram|grams|جرام|جم)\b/i);
  if (gram) { out.values.chargeGrams = gram[1]; out.read.push("chargeGrams"); }
  const volt = t.match(/(\d{2,3})\s*V\b/i);
  if (volt) { out.values.voltage = volt[1] + "V"; out.read.push("voltage"); }
  const pow = t.match(/(\d{2,4})\s*W\b/i);
  if (pow) { out.values.power = pow[1] + "W"; out.read.push("power"); }
  const lines = t.split(/\n/);
  for (const ln of lines) {
    const idx = ln.search(/MODEL|MODEL\s*NO|TYPE|موديل|الطراز/i);
    if (idx >= 0) {
      const after = ln.slice(idx).replace(/MODEL|MODEL\s*NO|NO\.?|TYPE|موديل|الطراز|[:#.]/gi, " ").trim();
      const tok = (after.match(/[A-Z0-9][A-Z0-9\-\/\.]{3,}/i) || [])[0];
      if (tok) { out.values.model = tok.toUpperCase(); out.read.push("model"); break; }
    }
  }
  if (!out.values.model && fallbackModel) { out.values.model = String(fallbackModel); }
  return out;
}

function openAddForm(modelId, modelLabel, ME, onDone) {
  const today = new Date().toISOString().slice(0, 10);
  const state = { busy: "", prog: 0, uploaded: "", ocrFields: [], err: "", text: "" };
  openSheet("إضافة لوحة مواصفات", modelLabel + " · " + modelId, (close) => {
    const body = el("div", {});
    const fLink = el("input", { class: "input", placeholder: "لينك صورة اللوحة على درايف", dir: "ltr" });
    const fDate = el("input", { class: "input", type: "date", value: today });
    const fModel = el("input", { class: "input", placeholder: "رقم الموديل المكتوب على اللوحة", dir: "ltr" });
    const fRef = el("input", { class: "input", placeholder: "نوع الشحنة (مثال R600a)", dir: "ltr" });
    const fGram = el("input", { class: "input", placeholder: "شحنة الشحنة بالجرام", dir: "ltr", inputmode: "numeric" });
    const fVolt = el("input", { class: "input", placeholder: "الجهد", dir: "ltr" });
    const fPow = el("input", { class: "input", placeholder: "القدرة", dir: "ltr" });
    const fNote = el("textarea", { class: "input", rows: "2", placeholder: "ملاحظة (اختياري)" });
    const lab = (t, node) => el("div", { style: "margin-bottom:8px" }, el("div", { class: "tiny", style: "margin-bottom:4px" }, t), node);

    const cam = el("input", { type: "file", accept: "image/*", capture: "environment", class: "input", style: "margin-top:8px" });
    let uploading = false;
    cam.addEventListener("change", async (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      // منع الرفع المكرر: نفس الملف (اسم+مقاس+وقت) أو رفع شغال بالفعل
      const sig = [f.name, f.size, f.lastModified].join("|");
      if (uploading || sig === state.lastSig) { e.target.value = ""; return; }
      uploading = true; state.lastSig = sig;
      state.err = ""; state.text = "";
      state.busy = "رفع الصورة على درايف…"; state.prog = 0; draw();
      try {
        const up = await uploadNameplatePhoto(f, modelId);
        state.uploaded = up.link;
        fLink.value = up.link;
        state.busy = "قراءة النص من الصورة…"; draw();
        const text = await ocrImage(f, (pr) => { state.prog = pr; draw(); });
        state.text = String(text || "").trim();
        const parsed = parsePlateText(state.text, "");
        const filled = [];
        if (parsed.values.model) { fModel.value = parsed.values.model; filled.push("رقم الموديل"); }
        if (parsed.values.refrigerant) { fRef.value = parsed.values.refrigerant; filled.push("نوع الشحنة"); }
        if (parsed.values.chargeGrams) { fGram.value = parsed.values.chargeGrams; filled.push("شحنة الجرام"); }
        if (parsed.values.voltage) { fVolt.value = parsed.values.voltage; filled.push("الجهد"); }
        if (parsed.values.power) { fPow.value = parsed.values.power; filled.push("القدرة"); }
        state.ocrFields = filled;
        if (!state.text) state.err = "الصورة مرفوعة، بس مفيش نص مقروء — صوّر اللوحة أقرب وبإضاءة أحسن، أو اكتب الخانات بإيدك.";
        else if (!filled.length) state.err = "الصورة مرفوعة، والنص اتقرأ بس مفيش قيمة اتطابقت — اكتب الخانات بإيدك.";
      } catch (err) {
        state.err = "الرفع فشل: " + (err && err.message ? err.message : "خطأ");
      } finally {
        uploading = false;
        e.target.value = "";
      }
      state.busy = ""; draw();
    });

    const draw = () => {
      body.replaceChildren(
        el("div", { class: "card", style: "background:#E7F8F4" },
          el("div", { class: "tiny", style: "font-weight:700" }, "١) صوّر لوحة المواصفات بالكاميرا"),
          el("div", { class: "tiny", style: "margin-top:4px" }, "الصورة بتترفع على درايف في فولدر «لوحات المواصفات» باسم " + modelId + "_" + today + ".jpg، وبتتشارك باللينك أوتوماتيك."),
          el("button", { class: "btn primary", style: "width:100%;margin-top:8px", onclick: () => cam.click() }, "صوّر اللوحة بالكاميرا"),
          cam,
          state.busy ? el("div", { class: "tiny", style: "margin-top:6px" }, state.busy + (state.prog ? " " + arNum(state.prog) + "%" : "")) : null,
          state.uploaded ? el("div", { class: "tiny", style: "margin-top:6px", color: "#0E7C66" },
            "اترفعت على درايف ✓ ",
            el("a", { href: state.uploaded, target: "_blank", rel: "noopener" }, "افتح الصورة")) : null,
          state.err ? el("div", { class: "tiny", style: "margin-top:6px", color: "#B42318" }, state.err) : null,
          state.ocrFields.length ? el("div", { class: "tiny", style: "margin-top:6px", color: "#8A5A00" },
            "قيم اتقرت من الصورة (OCR): " + state.ocrFields.join("، ") + " — راجعها قبل الحفظ.") : null,
          el("a", { class: "tiny", href: NAMEPLATE_FOLDER_URL, target: "_blank", rel: "noopener", style: "display:inline-block;margin-top:6px" }, "فولدر «لوحات المواصفات» على درايف")),
        el("div", { class: "tiny", style: "margin:10px 0 4px;font-weight:700" }, "٢) القيم اللي على اللوحة — سيب أي خانة فاضية لو مش مكتوبة (هتظهر «غير موثقة»)"),
        lab("لينك الصورة *", fLink),
        lab("تاريخ التصوير", fDate),
        lab("رقم الموديل", fModel),
        lab("نوع الشحنة", fRef),
        lab("شحنة الشحنة (جرام)", fGram),
        lab("الجهد", fVolt),
        lab("القدرة", fPow),
        lab("ملاحظة", fNote),
        el("button", { class: "btn primary", style: "width:100%", onclick: async (ev) => {
          const link = fLink.value.trim();
          if (!link) { toast("لينك الصورة مطلوب — صوّر اللوحة أو الصق اللينك"); return; }
          if (!/^https?:\/\//i.test(link)) { toast("اللينك لازم يبدأ بـ https"); return; }
          ev.target.disabled = true;
          try {
            await addNameplate(modelId, {
              driveLink: link, shotDate: fDate.value,
              plate: { model: fModel.value.trim(), refrigerant: fRef.value.trim(), chargeGrams: fGram.value.trim(),
                voltage: fVolt.value.trim(), power: fPow.value.trim() },
              note: fNote.value.trim(), ocrFields: state.ocrFields, ocrText: state.text.slice(0, 500)
            }, ME);
            toast("اللوحة اتسجلت");
            close();
            if (onDone) onDone();
          } catch (e) { ev.target.disabled = false; toast("الحفظ فشل: " + (e && e.message ? e.message : "خطأ")); }
        } }, "حفظ اللوحة"),
        cam
      );
    };
    draw();
    return body;
  });
}


/** بلوك العرض اللي بيتحط في صفحة الموديل — بيعيد رسم نفسه بعد أي إضافة */
export async function nameplateBlock(modelId, modelLabel, ME) {
  const wrap = el("div", {});
  const mount = async () => {
    const items = await loadNameplates(modelId);
    const conflicts = findConflicts(items);
    wrap.replaceChildren(
      el("div", { class: "section-title" }, "لوحات المواصفات — صور (" + arNum(items.length) + ")"),
      conflicts.length
        ? el("div", { class: "card", style: "background:#FDE8E8;border-color:#B42318" },
            el("div", { style: "font-weight:700" }, "⚠ تعارض بين اللوحات — " + arNum(conflicts.length) + " خانة"),
            el("div", { class: "tiny", style: "margin-top:4px" }, "القيمة المتعارضة مش بتستخدم في التشخيص ولا في المقارنة. راجع الصورتين وحدد الصح."),
            ...conflicts.map((c) => el("div", { class: "tiny", style: "margin-top:6px" },
              el("b", {}, c.ar + ": "), c.values.map((v) => v.v + (v.date ? " (" + v.date + ")" : "")).join("  ≠  "))))
        : null,
      el("div", { class: "card" },
        items.length
          ? el("div", {}, ...items.map((it) => el("div", { style: "padding:8px 0;border-bottom:1px solid #eee" },
              el("div", { class: "row between" },
                el("div", {}, el("div", { style: "font-weight:700" }, (it.plate && it.plate.model) || "لوحة بدون رقم موديل"),
                  el("div", { class: "tiny" }, "تصوير: " + (it.shotDate || EMPTY) + " · أضافها: " + (it.addedBy || EMPTY))),
                el("a", { class: "btn sm ghost", href: it.driveLink, target: "_blank", rel: "noopener" }, "الصورة")),
              el("div", { class: "tiny", style: "margin-top:4px" },
                ["نوع الشحنة: " + ((it.plate && it.plate.refrigerant) || EMPTY),
                 "شحنة: " + ((it.plate && it.plate.chargeGrams) || EMPTY),
                 "جهد: " + ((it.plate && it.plate.voltage) || EMPTY),
                 "قدرة: " + ((it.plate && it.plate.power) || EMPTY)].join(" · ")),
              (it.ocrFields && it.ocrFields.length)
                ? el("div", { class: "tiny", style: "color:#8A5A00" }, "قيم مقروءة بالOCR — راجعها: " + it.ocrFields.join("، "))
                : null,
              it.note ? el("div", { class: "tiny" }, it.note) : null)))
          : el("div", { class: "muted" }, EMPTY + " — مفيش لوحات مرفوعة للموديل ده"),
        el("button", { class: "btn primary sm", style: "margin-top:8px", onclick: () => openAddForm(modelId, modelLabel, ME, mount) }, "صوّر اللوحة"),
        el("button", { class: "btn ghost sm", style: "margin-top:8px;margin-inline-start:6px", onclick: () => openAddForm(modelId, modelLabel, ME, mount) }, "أضف باللينك")),
      el("div", { class: "tiny", style: "margin-top:4px" },
        "الصور في درايف (مش Firebase Storage)، وبتدخل مع النسخة الاحتياطية. كل لوحة سطر مستقل — مفيش كتابة فوق لوحة قديمة.")
    );
  };
  await mount();
  return wrap;
}
