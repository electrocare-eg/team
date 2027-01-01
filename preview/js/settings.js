import { db, doc, getDoc, setDoc, serverTimestamp } from "./fb.js?v=prev12";
import { el, toast, arNum, openSheet, emptyState, loadingState, describeReadError } from "./ui.js?v=prev12";
import { can, ROLES, listUsers, logActivity, editRecord } from "./store.js?v=prev12";

export const DEFAULTS = {
  inspectionFee: 250,
  warrantyLaborMonths: 6,
  warrantyPartsMonths: 12,
  paymentMethods: ["نقدي", "تحويل بنكي", "محفظة إلكترونية"],
  priorityLevels: ["عادي", "مستعجل", "طارئ"],
  workHours: "٨ ص – ١٢ م (الجمعة إجازة)"
};

export async function getSettings() {
  const s = await getDoc(doc(db, "settings", "app"));
  return s.exists() ? { ...DEFAULTS, ...s.data() } : { ...DEFAULTS };
}

export async function saveSettings(patch, user) {
  await setDoc(doc(db, "settings", "app"), { ...patch, updatedAt: serverTimestamp(), updatedBy: user?.uid || null }, { merge: true });
  await logActivity(user, "تعديل الإعدادات", "settings/app", Object.keys(patch).join(", "));
}

export async function renderSettings(ME) {
  const page = el("div", { class: "page" }, loadingState());
  const cfg = await getSettings();
  /* نفس التفرقة: ممنوع ≠ مفيش اتصال ≠ فشل تحميل */
  let users = [], usersErr = null;
  try { users = await listUsers(); }
  catch (e) { const d = describeReadError(e); console.warn("settings users read failed:", d.log); usersErr = d; }
  const num = (id, label, val, hint) => el("div", { class: "field" },
    el("label", {}, label), el("input", { id: "f_" + id, type: "number", value: val ?? "" }), hint ? el("div", { class: "tiny" }, hint) : null);

  page.replaceChildren(
    el("h2", { class: "title" }, "الإعدادات"),
    usersErr ? el("div", { class: "card", style: "border-color:#f0d0d0;background:#fdf6f6;margin-bottom:10px" },
      el("div", { class: "tiny", style: "color:#8a2b2b;font-weight:700" }, usersErr.text)) : null,
    el("div", { class: "subtitle" }, "الأسعار والضمان وطرق الدفع — القيم الافتراضية من قرارات إلكتروكير المعتمدة."),

    el("div", { class: "card" },
      el("h3", {}, "الأسعار"),
      num("fee", "رسوم المعاينة (ج.م)", cfg.inspectionFee, "تتخصم مرة واحدة عند إتمام الإصلاح"),
      el("div", { class: "tiny" }, "طرق الدفع: " + (cfg.paymentMethods || []).join(" · "))),

    el("div", { class: "card" },
      el("h3", {}, "الضمان"),
      num("labor", "ضمان أعمال الصيانة (شهور)", cfg.warrantyLaborMonths),
      num("parts", "ضمان قطع الغيار (شهور)", cfg.warrantyPartsMonths)),

    el("div", { class: "card" },
      el("h3", {}, "طرق الدفع"),
      el("div", { class: "field" }, el("label", {}, "كل طريقة في سطر"),
        el("textarea", { id: "f_methods" }, (cfg.paymentMethods || []).join("\n")))),

    can(ME, "settings.manage")
      ? el("button", { class: "btn primary block", onclick: async (e) => {
          e.target.disabled = true;
          try {
            await saveSettings({
              inspectionFee: Number(document.getElementById("f_fee").value) || 0,
              warrantyLaborMonths: Number(document.getElementById("f_labor").value) || 0,
              warrantyPartsMonths: Number(document.getElementById("f_parts").value) || 0,
              paymentMethods: document.getElementById("f_methods").value.split("\n").map((s) => s.trim()).filter(Boolean)
            }, ME);
            toast("الإعدادات اتحفظت");
          } catch (err) { toast("مقدرتش أحفظ: " + (err.code || err.message || err), true); }
          e.target.disabled = false;
        } }, "حفظ الإعدادات")
      : el("div", { class: "tiny" }, "تعديل الإعدادات للمدير بس."),

    el("div", { class: "section-title" }, "المستخدمون (" + arNum(users.length) + ")"),
    ...(users.length ? users.map((u) => el("div", { class: "card" },
      el("div", { class: "row between" },
        el("div", {}, el("h3", {}, u.name || u.email || "—"), el("div", { class: "muted" }, u.email || "")),
        el("span", { class: "pill" + (u.active === false ? " late" : " done") }, ROLES[u.role] || "بدون دور")),
      can(ME, "users.manage")
        ? el("div", { class: "actions" },
            el("button", { class: "btn sm ghost", onclick: () => openEditUser(ME, u) }, "تعديل الدور"),
            el("button", { class: "btn sm ghost", onclick: async () => {
              try {
                await editRecord("users", u.id, u, { active: u.active === false }, ME, u.email || u.id, ["active"]);
                toast(u.active === false ? "اتفعّل" : "اتوقف"); location.reload();
              } catch (err) { toast("مقدرتش: " + (err.code || err.message || err), true); }
            } }, u.active === false ? "تفعيل" : "إيقاف"))
        : null))
      : [emptyState("مفيش مستخدمين.")]),

    el("div", { class: "card" },
      el("h3", {}, "إضافة موظف"),
      el("div", { class: "muted", style: "margin-top:6px" }, "إنشاء الحساب (الإيميل وكلمة السر) بيتم من Firebase Authentication، وبعدها بيتفعّل من هنا."))
  );
  return page;
}

function openEditUser(ME, u) {
  openSheet("تعديل " + (u.name || u.email || ""), "الدور بيحدد الصلاحيات على مستوى قاعدة البيانات", (close) => {
    const body = el("div", {},
      el("div", { class: "field" }, el("label", {}, "الاسم"), el("input", { id: "u_name", value: u.name || "" })),
      el("div", { class: "field" }, el("label", {}, "الدور"),
        el("select", { id: "u_role" }, Object.entries(ROLES).map(([k, v]) =>
          el("option", { value: k, selected: k === u.role }, v)))),
      el("button", { class: "btn primary block", onclick: async (e) => {
        e.target.disabled = true;
        try {
          await editRecord("users", u.id, u, { name: document.getElementById("u_name").value.trim(), role: document.getElementById("u_role").value }, ME, u.email || u.id, ["name", "role"]);
          close(); toast("اتحفظ"); location.reload();
        } catch (err) { toast("مقدرتش أحفظ: " + (err.code || err.message || err), true); e.target.disabled = false; }
      } }, "حفظ")
    );
    return body;
  });
}
