/* أرشيف لوحات المواصفات (صور) — الصور بتتخزن في درايف، واللينك بيتخزن مع بيانات الموديل.
   قاعدة التخزين: Firestore ← settings/np_<Model_ID> (قواعد المشروع بتسمح بالكتابة على settings).
   ممنوع الكتابة فوق لوحة قديمة — كل لوحة سطر مستقل. القيم الفاضية بتظهر «غير موثقة». */
import { db, doc, getDoc, setDoc, serverTimestamp } from "./fb.js?v=105";
import { el, toast, arNum, openSheet } from "./ui.js?v=105";
import { logActivity } from "./store.js?v=105";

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

function openAddForm(modelId, modelLabel, ME, onDone) {
  const today = new Date().toISOString().slice(0, 10);
  openSheet("إضافة لوحة مواصفات", modelLabel + " · " + modelId, (close) => {
    const fLink = el("input", { class: "input", placeholder: "لينك صورة اللوحة على درايف", dir: "ltr" });
    const fDate = el("input", { class: "input", type: "date", value: today });
    const fModel = el("input", { class: "input", placeholder: "رقم الموديل المكتوب على اللوحة", dir: "ltr" });
    const fRef = el("input", { class: "input", placeholder: "نوع الشحنة (مثال R600a)", dir: "ltr" });
    const fGram = el("input", { class: "input", placeholder: "شحنة الشحنة بالجرام", dir: "ltr", inputmode: "numeric" });
    const fVolt = el("input", { class: "input", placeholder: "الجهد", dir: "ltr" });
    const fPow = el("input", { class: "input", placeholder: "القدرة", dir: "ltr" });
    const fNote = el("textarea", { class: "input", rows: "2", placeholder: "ملاحظة (اختياري)" });
    const lab = (t, node) => el("div", { style: "margin-bottom:8px" }, el("div", { class: "tiny", style: "margin-bottom:4px" }, t), node);

    return el("div", {},
      el("div", { class: "card", style: "background:#E7F8F4" },
        el("div", { class: "tiny", style: "font-weight:700" }, "ارفع الصورة في فولدر درايف الأول، وبعدين الصق اللينك هنا."),
        el("div", { class: "tiny", style: "margin-top:4px" }, "اسم الملف: " + modelId + "_" + today + ".jpg"),
        el("a", { class: "tiny", href: NAMEPLATE_FOLDER_URL, target: "_blank", rel: "noopener", style: "display:inline-block;margin-top:6px" }, "افتح فولدر «لوحات المواصفات» على درايف")),
      lab("لينك الصورة *", fLink),
      lab("تاريخ التصوير", fDate),
      lab("القيم اللي على اللوحة — سيب أي خانة فاضية لو مش مكتوبة (هتظهر «غير موثقة»)", el("div", {})),
      lab("رقم الموديل", fModel),
      lab("نوع الشحنة", fRef),
      lab("شحنة الشحنة (جرام)", fGram),
      lab("الجهد", fVolt),
      lab("القدرة", fPow),
      lab("ملاحظة", fNote),
      el("button", { class: "btn primary", style: "width:100%", onclick: async (ev) => {
        const link = fLink.value.trim();
        if (!link) { toast("لينك الصورة مطلوب"); return; }
        if (!/^https?:\/\//i.test(link)) { toast("اللينك لازم يبدأ بـ https"); return; }
        ev.target.disabled = true;
        try {
          await addNameplate(modelId, {
            driveLink: link, shotDate: fDate.value,
            plate: { model: fModel.value.trim(), refrigerant: fRef.value.trim(), chargeGrams: fGram.value.trim(),
              voltage: fVolt.value.trim(), power: fPow.value.trim() },
            note: fNote.value.trim()
          }, ME);
          toast("اللوحة اتسجلت");
          close();
          if (onDone) onDone();
        } catch (e) { ev.target.disabled = false; toast("الحفظ فشل: " + (e && e.message ? e.message : "خطأ")); }
      } }, "حفظ اللوحة")
    );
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
              it.note ? el("div", { class: "tiny" }, it.note) : null)))
          : el("div", { class: "muted" }, EMPTY + " — مفيش لوحات مرفوعة للموديل ده"),
        el("button", { class: "btn ghost sm", style: "margin-top:8px", onclick: () => openAddForm(modelId, modelLabel, ME, mount) }, "أضف لوحة مواصفات")),
      el("div", { class: "tiny", style: "margin-top:4px" },
        "الصور في درايف (مش Firebase Storage)، وبتدخل مع النسخة الاحتياطية. كل لوحة سطر مستقل — مفيش كتابة فوق لوحة قديمة.")
    );
  };
  await mount();
  return wrap;
}
