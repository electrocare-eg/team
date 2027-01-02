import { db, collection, doc, getDoc, setDoc, addDoc, getDocs, query, orderBy, limit, serverTimestamp } from "./fb.js?v=571";
import { el, toast, arNum, fmtDateTime, openSheet, emptyState, loadingState, arError } from "./ui.js?v=571";
import { can, logActivity, listBookings, upsertCustomer } from "./store.js?v=571";

export const DEFAULT_ENDPOINT = "https://script.google.com/macros/s/AKfycbxvVUxpAIACrZx-EJHG8XtN8PFAfvLeFW02u99NnBwCNvRh8obVp8-Zm1JNmG9AH2Uw/exec";

export async function getSyncConfig() {
  const s = await getDoc(doc(db, "settings", "sync"));
  return s.exists() ? s.data() : { endpoint: DEFAULT_ENDPOINT, token: "" };
}

export async function saveSyncConfig(cfg, user) {
  await setDoc(doc(db, "settings", "sync"), { ...cfg, updatedAt: serverTimestamp(), updatedBy: user?.uid || null }, { merge: true });
  await logActivity(user, "إعداد المزامنة", "settings/sync", "تم حفظ رابط المزامنة");
}

async function fetchSheetRows(cfg) {
  const url = cfg.endpoint + "?token=" + encodeURIComponent(cfg.token);
  const res = await fetch(url, { method: "GET" });
  const txt = await res.text();
  let data;
  try { data = JSON.parse(txt); } catch { throw new Error("رد غير مفهوم من السكربت"); }
  if (data.ok === false) throw new Error(data.error || "السكربت رفض الطلب");
  return data.rows || data.bookings || [];
}

const norm = (r) => ({
  orderCode: (r["كود الطلب"] || r.orderCode || "").toString().trim(),
  customerCode: (r["كود العميل"] || r.customerCode || "").toString().trim(),
  name: (r["الاسم"] || r.name || "").toString().trim(),
  phone: (r["التليفون"] || r.phone || "").toString().replace(/\D/g, ""),
  city: (r["المدينة/المركز"] || r.city || "").toString().trim(),
  village: (r["القرية/الحي"] || r.village || "").toString().trim(),
  address: (r["القرية/العنوان"] || r.address || "").toString().trim(),
  device: (r["الجهاز"] || r.device || "").toString().trim(),
  problem: (r["المشكلة"] || r.problem || "").toString().trim(),
  notes: (r["ملاحظات"] || r.notes || "").toString().trim(),
  preferredTime: (r["الميعاد المناسب"] || r.preferredTime || "").toString().trim(),
  heardFrom: (r["عرفت عننا منين؟"] || r.heardFrom || "").toString().trim(),
  source: (r["مصدر الحجز (كود)"] || r.source || "order").toString().trim(),
  referralCode: (r["كود التوصية"] || r.referralCode || "").toString().trim(),
  status: (r["الحالة"] || r.status || "جديد").toString().trim(),
  sheetDate: (r["التاريخ"] || r.dateText || "").toString().trim()
});

/** تجربة الاتصال بالسكربت بحجز اختباري (test:true) — ما بيستهلكش أرقام حقيقية */
export async function testEndpoint(cfg) {
  const body = {
    action: "createBooking", token: cfg.token, test: true,
    clientRef: "conn-test-" + Date.now(),
    name: "اختبار اتصال", phone: "01000000000",
    device: "ثلاجة", problem: "اختبار", source: "app-test"
  };
  const res = await fetch(cfg.endpoint, {
    method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body)
  });
  const txt = await res.text();
  let data;
  try { data = JSON.parse(txt); } catch { throw new Error("رد غير مفهوم من السكربت"); }
  if (!data || data.ok !== true) throw new Error((data && data.error) || "السكربت رفض الاختبار");
  return data;
}

export async function runSync(user) {
  const cfg = await getSyncConfig();
  if (!cfg.token) throw new Error("مفتاح المزامنة مش متسجل. اكتبه من الإعدادات.");
  const rows = (await fetchSheetRows(cfg)).map(norm).filter((r) => r.orderCode && r.name);
  const all = await listBookings(1000);
  const existing = new Set(all.map((b) => b.orderCode).filter(Boolean));
  // الشيت لسه فيه الأكواد القديمة — بعد إعادة الترقيم مايصحش ترجع كحجوزات جديدة
  const retired = new Set();
  for (const b of all) for (const h of (b.codeHistory || [])) if (h && h.from) retired.add(String(h.from));
  let added = 0, skipped = 0;
  for (const r of rows) {
    if (existing.has(r.orderCode) || retired.has(String(r.orderCode))) { skipped++; continue; }
    if (/تجربة/.test(r.name)) { skipped++; continue; }
    const customer = await upsertCustomer(r.phone, { name: r.name, city: r.city, village: r.village, address: r.address }, user);
    await addDoc(collection(db, "bookings"), {
      ...r, customerId: customer?.id || "", customerCode: r.customerCode || customer?.code || "",
      syncState: "synced", createdAt: serverTimestamp(), createdBy: user?.uid || null, updatedAt: serverTimestamp()
    });
    existing.add(r.orderCode); added++;
  }
  /* قواعد فايرستور بترفض الكتابة على sync_logs — الحجوزات بتتضاف قبل السطر ده،
     فلازم الفشل ما يوصلش للمستخدم كأن المزامنة كلها فشلت */
  let logged = true;
  try {
    await addDoc(collection(db, "sync_logs"), {
      type: "sheets", added, skipped, total: rows.length,
      at: serverTimestamp(), by: user?.uid || null, byName: user?.name || ""
    });
  } catch (e) {
    logged = false;
    console.warn("سجل المزامنة ما اتسجلش:", e && (e.code || e.message));
  }
  try { await logActivity(user, "مزامنة الشيت", "bookings", `جديد ${added} — متخطى ${skipped}`); }
  catch (e) { logged = false; console.warn("سجل الحركة ما اتسجلش:", e && (e.code || e.message)); }
  return { added, skipped, total: rows.length, logged };
}

export async function renderSyncSettings(ME) {
  const page = el("div", { class: "page" }, loadingState());
  const cfg = await getSyncConfig();
  const logs = await getDocs(query(collection(db, "sync_logs"), orderBy("at", "desc"), limit(5))).catch(() => ({ docs: [] }));
  const statusBox = el("div", { class: "card", hidden: true, style: "margin-bottom:10px;font-size:13.5px" });
  page.replaceChildren(
    el("h2", { class: "title" }, "المزامنة مع الشيت"),
    el("div", { class: "subtitle" }, "الشيت هو مصدر استقبال الحجوزات. المزامنة بتنزل الجديد بس — مفيش تكرار."),
    el("div", { class: "card" },
      el("div", { class: "field" }, el("label", {}, "رابط السكربت"), el("input", { id: "sy_url", value: cfg.endpoint || DEFAULT_ENDPOINT, dir: "ltr" })),
      el("div", { class: "field" }, el("label", {}, "المفتاح"), el("input", { id: "sy_token", type: "password", value: cfg.token || "", dir: "ltr" })),
      el("div", { class: "actions" },
        el("button", { class: "btn primary", onclick: async (e) => {
          e.target.disabled = true;
          try {
            const cfg = { endpoint: document.getElementById("sy_url").value.trim(), token: document.getElementById("sy_token").value.trim() };
            await saveSyncConfig(cfg, ME);
            toast("اتحفظ — بجرب الاتصال…");
            try {
              const r = await testEndpoint(cfg);
              toast("الاتصال شغال — كود اختباري " + (r.orderCode || "OK"));
            } catch (err) {
              toast("اتحفظ بس الاختبار فشل: " + arError(err), true);
            }
          } catch (err) { toast("مقدرتش أحفظ: " + arError(err), true); }
          e.target.disabled = false;
        } }, "حفظ"),
        el("button", { class: "btn ghost", onclick: async (e) => {
          e.target.disabled = true;
          try {
            const r = await runSync(ME);
            /* سطرين منفصلين: نتيجة الحجوزات، وحالة سجل المزامنة — مش رسالة واحدة مدموجة */
            statusBox.replaceChildren(
              el("div", { style: "color:#0c6b5e;font-weight:700" }, el("bdi", { dir: "auto", class: "bidi" },
                "الحجوزات اتزامنت · جديد " + arNum(r.added) + " · متخطى " + arNum(r.skipped))),
              el("div", { style: "margin-top:4px;color:" + (r.logged === false ? "#8a6200" : "#0c6b5e") }, el("bdi", { dir: "auto", class: "bidi" },
                r.logged === false ? "سجل المزامنة: ما اتكتبش — القواعد رافضة الكتابة (الصلاحيات)" : "سجل المزامنة: اتكتب")));
            statusBox.hidden = false;
          }
          catch (err) {
            statusBox.replaceChildren(el("div", { style: "color:#8a2b2b;font-weight:700" }, el("bdi", { dir: "auto", class: "bidi" }, "المزامنة فشلت: " + arError(err))));
            statusBox.hidden = false;
          }
          e.target.disabled = false;
        } }, "مزامنة الآن"),
        el("button", { class: "btn ghost", onclick: async (e) => {
          e.target.disabled = true;
          try {
            const r = await pushPendingBookings(ME);
            toast(r.total === 0 ? "مفيش حجوزات معلقة" : `تم ${r.ok} · فشل ${r.fail}${r.lastErr ? " — " + r.lastErr : ""}`, r.fail > 0);
          } catch (err) { toast(arError(err), true); }
          e.target.disabled = false;
        } }, "إرسال الحجوزات المعلقة"),
        el("button", { class: "btn ghost", onclick: async (e) => {
          e.target.disabled = true;
          try { const n = await downloadBackup(ME); toast(`اتنزلت نسخة فيها ${n} مستند`); }
          catch (err) { toast("مقدرتش أصدّر: " + arError(err), true); }
          e.target.disabled = false;
        } }, "نزّل نسخة من البيانات")),
      statusBox,
      el("div", { class: "tiny", style: "margin-top:8px" }, "المفتاح بيتحفظ في قاعدة البيانات ومش بيظهر في الكود.")),
    el("div", { class: "card" },
      el("h3", {}, "النسخ الاحتياطي"),
      el("div", { class: "muted", style: "margin-top:6px" }, "نزّل نسخة كاملة من البيانات (JSON) على جهازك. اعملها كل يوم قبل ما تقفل — آخر ١٤ نسخة تحتفظ بيهم على درايف."),
      el("div", { class: "tiny", style: "margin-top:6px" }, "آخر نسخة: " + (logs.docs.find((d) => d.data().type === "backup") ? fmtDateTime(logs.docs.find((d) => d.data().type === "backup").data().at) : "لسه ما اتعملتش")),
      can(ME, "users.manage") ? el("button", { class: "btn ghost block", style: "margin-top:8px", onclick: () => openRestore(ME) }, "استعادة من نسخة") : null),
    el("div", { class: "section-title" }, "آخر عمليات المزامنة"),
    ...(logs.docs.length ? logs.docs.map((d) => {
      const x = d.data();
      return el("div", { class: "card row between" },
        el("div", {}, el("h3", {}, "مزامنة"), el("div", { class: "muted" }, `جديد ${arNum(x.added || 0)} · متخطى ${arNum(x.skipped || 0)}`)),
        el("span", { class: "tiny" }, fmtDateTime(x.at)));
    }) : [emptyState("لسه ما اتعملتش مزامنة.")])
  );
  return page;
}


/** إرسال حجز محلي إلى الشيت — آمن للتكرار بفضل clientRef */
export async function pushBookingToSheet(booking, user, opts = {}) {
  const cfg = await getSyncConfig();
  if (!cfg.token) throw new Error("مفتاح المزامنة مش متسجل — اكتبه من إعدادات المزامنة");
  const body = {
    action: "createBooking",
    token: cfg.token,
    clientRef: booking.id,
    orderCode: booking.orderCode || "",
    customerCode: booking.customerCode || "",
    name: booking.name || "",
    phone: booking.phone || "",
    city: booking.city || "",
    village: booking.village || "",
    address: booking.address || "",
    appliance: booking.device || "",
    problem: booking.problem || "",
    notes: booking.notes || "",
    time: booking.preferredTime || "",
    source: booking.source || "app",
    src: booking.source || "app",
    ref: booking.referralCode || ""
  };
  if (opts.test) body.test = true;

  const res = await fetch(cfg.endpoint, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(body)
  });
  const txt = await res.text();
  let data;
  try { data = JSON.parse(txt); } catch { throw new Error("رد غير مفهوم من السكربت — جرّب تاني"); }
  if (!data || data.ok !== true) throw new Error((data && data.error) || "السكربت رفض الحجز");

  const { doc: d, updateDoc: ud, serverTimestamp: st } = await import("./fb.js?v=571");
  await ud(d(db, "bookings", booking.id), {
    orderCode: data.orderCode || booking.orderCode || "",
    customerCode: data.customerCode || booking.customerCode || "",
    sheetRow: data.row || null,
    syncState: "synced", syncedAt: st(), updatedAt: st()
  });
  await logActivity(user, "إرسال حجز للشيت", data.orderCode || booking.id, booking.name || "");
  return data;
}

export async function pushPendingBookings(user) {
  const list = (await listBookings(500)).filter((b) => b.syncState === "pending");
  let ok = 0, fail = 0, lastErr = "";
  for (const b of list) {
    try { await pushBookingToSheet(b, user); ok++; }
    catch (e) { fail++; lastErr = e.message || String(e); }
  }
  return { ok, fail, lastErr, total: list.length };
}


const BACKUP_COLLECTIONS = ["users","customers","bookings","work_orders","parts","inventory_movements",
  "part_requests","invoices","payments","warranties","activity_logs","notifications","sync_logs","settings","counters",
  /* دي كانت ناقصة والنسخة بتطلع مش كاملة من غيرها */
  "models","quizAttempts"];

/** ينزّل نسخة كاملة من بيانات Firestore كملف JSON على الجهاز */
export async function downloadBackup(ME) {
  const { getDocs: gd, collection: cl } = await import("./fb.js?v=571");
  const proj = (db && db.app && db.app.options && db.app.options.projectId) || "غير معروف";
  const dump = { exportedAt: new Date().toISOString(), project: proj, collections: {} };
  let total = 0;
  for (const c of BACKUP_COLLECTIONS) {
    try {
      const s = await gd(cl(db, c));
      dump.collections[c] = s.docs.map((d) => ({ id: d.id, ...d.data() }));
      total += s.size;
    } catch (e) { dump.collections[c] = { error: e.code || String(e) }; }
  }
  const blob = new Blob([JSON.stringify(dump, null, 1)], { type: "application/json" });
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `electrocare-team-firestore-${stamp}.json`;
  document.body.append(a); a.click(); a.remove();
  try {
    const { addDoc: ad } = await import("./fb.js?v=571");
    await ad(collection(db, "sync_logs"), {
      type: "backup", documents: total, fileName: a.download,
      at: serverTimestamp(), by: ME.uid, byName: ME.name || ME.email || ""
    });
  } catch (e) { /* لو السجل فشل النسخة اتنزلت خلاص */ }
  await logActivity(ME, "تصدير نسخة احتياطية", "firestore", `مستندات ${total}`);
  return total;
}

/* ---------------- الاستعادة من نسخة احتياطية (مدير فقط) ----------------
   مفيش حذف تلقائي لأي حاجة. الاستعادة بتكتب/تحدّث المستندات اللي في الملف بس،
   وبعد معاينة واضحة (كل مجموعة وكام مستند، وكام واحد موجود بالفعل) وتأكيد مكتوب. */
export async function openRestore(ME) {
  const body = el("div", {});
  const info = el("div", { class: "tiny", style: "margin:8px 0" }, "اختار ملف النسخة (JSON) اللي نزّلته من الشاشة دي.");
  const file = el("input", { type: "file", accept: ".json,application/json", style: "margin:10px 0" });
  const preview = el("div", {});
  const confirmWrap = el("div", {});
  let parsed = null;

  const btn = el("button", { class: "btn primary block", disabled: true, style: "margin-top:10px" }, "ابدأ الاستعادة");
  btn.onclick = async () => {
    if (!parsed) return;
    const typed = (confirmWrap.querySelector("#restoreWord") || {}).value || "";
    if (typed.trim() !== "استعادة") { toast("اكتب كلمة «استعادة» للتأكيد", true); return; }
    btn.disabled = true;
    const progress = el("div", { class: "tiny", style: "margin-top:8px" }, "بنكتب…");
    confirmWrap.append(progress);
    let wrote = 0, failed = 0;
    const { setDoc } = await import("./fb.js?v=571");
    for (const [coll, rows] of Object.entries(parsed.collections || {})) {
      if (!Array.isArray(rows)) continue;
      for (const row of rows) {
        const { id, ...data } = row || {};
        if (!id) { failed++; continue; }
        try { await setDoc(doc(db, coll, id), data, { merge: true }); wrote++; }
        catch (e) { failed++; }
      }
      progress.textContent = `بنكتب… ${arNum(wrote)} مستند (فشل ${arNum(failed)})`;
    }
    progress.textContent = `خلصت: اتكتب ${arNum(wrote)} مستند · فشل ${arNum(failed)}`;
    try { await logActivity(ME, "استعادة نسخة احتياطية", "firestore", `مستندات ${wrote}`); } catch (e) {}
    toast(`الاستعادة خلصت — ${wrote} مستند`, failed > 0);
  };

  file.onchange = async () => {
    preview.replaceChildren(); confirmWrap.replaceChildren(); parsed = null; btn.disabled = true;
    const f = file.files && file.files[0];
    if (!f) return;
    let json = null;
    try { json = JSON.parse(await f.text()); }
    catch (e) { preview.replaceChildren(el("div", { style: "color:#8a2b2b;font-weight:700" }, "الملف مش JSON صالح.")); return; }
    if (!json || !json.collections) { preview.replaceChildren(el("div", { style: "color:#8a2b2b;font-weight:700" }, "الملف مش نسخة احتياطية من إلكتروكير.")); return; }
    parsed = json;
    /* المعاينة: كل مجموعة وكام مستند، وكام واحد موجود بالفعل */
    const { getCountFromServer } = await import("./fb.js?v=571");
    const rows = [];
    for (const [coll, list] of Object.entries(json.collections)) {
      if (!Array.isArray(list)) { rows.push([coll, "—", "خطأ في النسخة", "متخطّى"]); continue; }
      let existing = 0;
      try { const c = await getCountFromServer(collection(db, coll)); existing = c.data().count; } catch (e) { existing = -1; }
      rows.push([coll, arNum(list.length), existing >= 0 ? arNum(existing) : "؟", list.length ? "هيتكتب" : "فاضي"]);
    }
    const table = el("table", { class: "tbl", style: "width:100%;font-size:13px;margin-top:8px" },
      el("thead", {}, el("tr", {},
        el("th", { style: "text-align:right" }, "المجموعة"), el("th", {}, "في النسخة"),
        el("th", {}, "موجود حاليًا"), el("th", {}, "الإجراء"))),
      el("tbody", {}, rows.map((r) => el("tr", {}, r.map((c) => el("td", { style: "padding:6px 4px" }, c))))));
    const meta = el("div", { class: "tiny", style: "margin-top:6px" },
      `نسخة بتاريخ ${json.exportedAt ? String(json.exportedAt).slice(0, 16).replace("T", " ") : "غير معروف"} · مشروع ${json.project || "غير معروف"}`);
    preview.append(meta, table, el("div", { class: "tiny", style: "margin-top:8px;color:#8a6200" },
      "الاستعادة بتضيف وتحدّث المستندات اللي في الملف بس — مفيش حذف لأي حاجة موجودة عندك."));
    const word = el("input", { id: "restoreWord", placeholder: "اكتب: استعادة", style: "margin-top:10px" });
    word.oninput = () => { btn.disabled = word.value.trim() !== "استعادة"; };
    confirmWrap.append(word);
  };

  body.append(info, file, preview, confirmWrap, btn);
  openSheet("استعادة نسخة احتياطية", "للمدير فقط — بمعاينة قبل أي كتابة", () => body);
}
