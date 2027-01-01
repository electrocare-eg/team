import { sessionGet, sessionDrop, dayDrop } from "./cache.js?v=prev15";
/* أي كتابة في المخزن تلغي كاش الأصناف وملخص المخزون فورًا */
function dropStock() { sessionDrop("parts"); try { localStorage.removeItem("ec-day:invsum"); } catch (e) {} }
import { db, auth, collection, doc, getDoc, getDocs, setDoc, addDoc, updateDoc, query, where, orderBy, limit,
  getCountFromServer, serverTimestamp, runTransaction } from "./fb.js?v=prev15";

/* هوية المنفذ الحقيقية — للسجلات اللي بتتكتب من غير ما تكون شايلة ME */
export async function currentIdentity() {
  const u = auth && auth.currentUser;
  if (!u) return null;
  try {
    const d = await getDoc(doc(db, "users", u.uid));
    if (d.exists()) {
      const x = d.data();
      return { uid: u.uid, name: x.name || u.email || "", email: u.email || "", role: x.role || null };
    }
  } catch (e) { /* لو المستند مش مقروء، بنسجل الإيميل على الأقل */ }
  return { uid: u.uid, name: u.email || "", email: u.email || "", role: null };
}

/* ---------------- roles & permissions ---------------- */
export const ROLES = {
  admin: "مدير النظام",
  ops: "المشرف",
  tech: "فني الصيانة",
  accountant: "المحاسب",
  inventory: "أمين المخزن"
};

const PERM = {
  admin:       ["bookings.read", "bookings.write", "wo.read.all", "wo.assign", "wo.write", "diag.write", "repair.write",
                "parts.read", "parts.write", "parts.approve", "invoices.read", "invoices.write", "payments.write",
                "warranty.read", "warranty.write", "reports.read", "users.manage", "settings.manage", "audit.read"],
  ops:         ["bookings.read", "bookings.write", "wo.read.all", "wo.assign", "wo.write", "reports.read", "warranty.read"],
  tech:        ["bookings.read.own", "wo.read.own", "wo.status", "diag.write", "repair.write", "parts.read", "parts.request"],
  accountant:  ["bookings.read", "wo.read.all", "invoices.read", "invoices.write", "payments.write", "reports.read", "warranty.read"],
  inventory:   ["parts.read", "parts.write", "parts.approve", "reports.read"]
};

export function can(user, perm) {
  if (!user || !user.role) return false;
  return (PERM[user.role] || []).includes(perm);
}

/* ---------------- audit ---------------- */
export async function logActivity(user, action, target, details = "", changes = null) {
  dayDrop("activity_logs");
  try {
    await addDoc(collection(db, "activity_logs"), {
      action, target, details,
      changes: changes || null,
      userId: user?.uid || null, userName: user?.name || "", role: user?.role || "",
      createdAt: serverTimestamp()
    });
  } catch (e) { console.warn("audit failed", e); }
}

/** يسجل الفرق بين القديم والجديد في سجل النشاط */
export function diffOf(before, after, fields) {
  const out = [];
  for (const f of fields) {
    const a = before?.[f], b = after?.[f];
    const norm = (v) => {
      if (v === null || v === undefined) return "";
      if (Array.isArray(v)) return v.map((x) => (x && typeof x === "object" ? (x.name || x.device || x.label || "عنصر") : String(x))).join("، ");
      if (typeof v === "object") return v.name || v.label || "قيمة";
      return String(v);
    };
    if (norm(a) !== norm(b)) out.push({ field: f, from: norm(a), to: norm(b) });
  }
  return out;
}

export async function editRecord(col, id, before, patch, user, label, fields) {
  const changes = diffOf(before, patch, fields || Object.keys(patch));
  if (!changes.length) return false;
  await updateDoc(doc(db, col, id), { ...patch, updatedAt: serverTimestamp(), updatedBy: user?.uid || null });
  if (col === "parts") dropStock();
  if (col === "customers") { sessionDrop("customers:400"); dayDrop("customers"); }
  if (col === "invoices") { dayDrop("invoices"); dayDrop("payments"); }
  await logActivity(user, "تعديل", label || id, changes.map((c) => `${c.field}: ${c.from} ← ${c.to}`).join(" | "), changes);
  return true;
}

/** تعديل كمية صنف بحركة مخزون موثقة — بترانساكشن ومفتاح حركة ثابت (مفيش خصم مكرر) */
function bucketOf(qty, reorder) {
  const hasQ = !(qty === null || qty === undefined || qty === "");
  if (!hasQ) return "notCounted";
  const n = Number(qty);
  const hasR = !(reorder === null || reorder === undefined || reorder === "");
  if (n === 0) return "zero";
  if (hasR && n <= Number(reorder)) return "below";
  return "available";
}

export async function adjustStock(part, newQty, reason, user, opId) {
  const after = Number(newQty);
  if (!Number.isFinite(after)) throw new Error("كمية غير صحيحة");
  /* مفتاح ثابت: نفس العملية لو اتبعتت تاني مش بتتخصم مرتين */
  const key = opId || ((user?.uid || "anon") + "-" + part.id + "-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8));
  const moveRef = doc(db, "inventory_movements", key);
  const partRef = doc(db, "parts", part.id);
  const sumRef = doc(db, "stats", "inventory");

  const res = await runTransaction(db, async (tx) => {
    const mv = await tx.get(moveRef);
    if (mv.exists()) return { dup: true };
    const ps = await tx.get(partRef);
    if (!ps.exists()) throw new Error("الصنف مش موجود");
    const pd = ps.data() || {};
    const cur = pd.qty;
    const before = (cur === null || cur === undefined || cur === "") ? 0 : Number(cur);
    if (after - before === 0) return { dup: false, noop: true, before, after };
    const ss = await tx.get(sumRef);
    const reorder = (pd.reorder !== null && pd.reorder !== undefined && pd.reorder !== "") ? pd.reorder : pd.reorderPoint;
    const from = bucketOf(cur, reorder);
    const to = bucketOf(after, reorder);
    tx.set(moveRef, {
      partId: part.id, partName: part.name || "", serial: String(part.serial || ""),
      type: "تسوية", qty: after - before, beforeQty: before, afterQty: after, reason: reason || "",
      userId: user?.uid || null, userName: user?.name || "", opId: key, createdAt: serverTimestamp()
    });
    tx.update(partRef, { qty: after, updatedAt: serverTimestamp(), updatedBy: user?.uid || null });
    if (ss.exists() && from !== to) {
      const d = ss.data() || {};
      const next = { notCounted: d.notCounted || 0, zero: d.zero || 0, below: d.below || 0, available: d.available || 0 };
      if (next[from] !== undefined) next[from] = Math.max(0, next[from] - 1);
      if (next[to] !== undefined) next[to] = next[to] + 1;
      next.at = Date.now();
      next.day = new Date().toDateString();
      tx.set(sumRef, next, { merge: true });
    }
    return { dup: false, before, after };
  });

  if (res.dup) return false;
  if (res.noop) return false;
  dropStock();
  await logActivity(user, "تسوية مخزون", part.name || part.id, `${res.before} ← ${after} (${reason || "بدون سبب"})`,
    [{ field: "qty", from: String(res.before), to: String(after) }]);
  return true;
}

export async function nextOrderCode() {
  const ref = doc(db, "counters", "order");
  return await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const month = ym();
    let seq = ORDER_SEQ_START, lastMonth = month;
    if (snap.exists()) {
      const d = snap.data();
      lastMonth = d.month || month;
      seq = Math.max((lastMonth === month ? (d.seq || 0) : 0) + 1, ORDER_SEQ_START);
    }
    tx.set(ref, { month, seq, updatedAt: serverTimestamp() }, { merge: true });
    return `EC-${month}-${pad4(seq)}`;
  });
}

export async function nextCustomerCode() {
  const ref = doc(db, "counters", "customer");
  return await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const seq = snap.exists() ? (snap.data().seq || 0) + 1 : 1;
    tx.set(ref, { seq, updatedAt: serverTimestamp() }, { merge: true });
    return `C-${pad4(seq)}`;
  });
}

/* ---------------- customers ---------------- */
export async function upsertCustomer(phone, data, user) {
  const clean = String(phone || "").replace(/\D/g, "");
  if (!clean) return null;
  const q = query(collection(db, "customers"), where("phone", "==", clean), limit(1));
  const res = await getDocs(q);
  if (!res.empty) {
    const d = res.docs[0];
    await updateDoc(doc(db, "customers", d.id), { ...data, updatedAt: serverTimestamp(), updatedBy: user?.uid || null });
    return { id: d.id, ...d.data(), ...data };
  }
  const code = await nextCustomerCode();
  const ref = await addDoc(collection(db, "customers"), {
    ...data, phone: clean, code,
    createdAt: serverTimestamp(), createdBy: user?.uid || null,
    updatedAt: serverTimestamp(), updatedBy: user?.uid || null
  });
  return { id: ref.id, ...data, phone: clean, code };
}

/* ---------------- bookings ---------------- */
export const BOOKING_STATUS = ["جديد", "تمت المراجعة", "تم إنشاء أمر شغل", "ملغي"];

export async function createBooking(form, user, source = "manual") {
  const orderCode = await nextOrderCode();
  const customer = await upsertCustomer(form.phone, {
    name: form.name, area: form.village || form.city || "", city: form.city || "", address: form.address || ""
  }, user);
  const data = {
    orderCode,
    customerCode: customer?.code || "",
    customerId: customer?.id || "",
    name: form.name,
    phone: String(form.phone || "").replace(/\D/g, ""),
    city: form.city || "",
    village: form.village || "",
    address: form.address || "",
    device: form.device || "",
    brand: form.brand || "",
    problem: form.problem || "",
    notes: form.notes || "",
    preferredTime: form.preferredTime || "",
    heardFrom: form.heardFrom || "",
    source: form.source || "manual",
    referralCode: form.referralCode || "",
    status: "جديد",
    syncState: "pending",       // يتزامن مع الشيت بعد اعتماد دالة الإنشاء
    createdAt: serverTimestamp(),
    createdBy: user?.uid || null,
    createdByName: user?.name || "",
    updatedAt: serverTimestamp(),
    updatedBy: user?.uid || null
  };
  const ref = await addDoc(collection(db, "bookings"), data);
  await logActivity(user, "إنشاء حجز", orderCode, `${form.name} — ${form.device} (${source})`);
  return { id: ref.id, ...data };
}

export async function listBookings(max = 300) {
  /* كاش جلسة: كل الشاشات بتاخد نفس النتيجة، قراءة واحدة بس */
  return sessionGet("bookings:" + max, async () => {
    const q = query(collection(db, "bookings"), orderBy("createdAt", "desc"), limit(max));
    const res = await getDocs(q);
    return res.docs.map((d) => ({ id: d.id, ...d.data() }));
  });
}

export async function updateBooking(id, patch, user, note = "") {
  await updateDoc(doc(db, "bookings", id), { ...patch, updatedAt: serverTimestamp(), updatedBy: user?.uid || null });
  await logActivity(user, "تعديل حجز", id, note);
}

/* ---------------- work orders ---------------- */
export async function createWorkOrder(booking, user, extra = {}) {
  const now = new Date();
  const woCode = `WO-${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, "0")}-${String(booking.orderCode || "").slice(-4)}`;
  const data = {
    woCode,
    bookingId: booking.id,
    orderCode: booking.orderCode || "",
    customerId: booking.customerId || "",
    customerCode: booking.customerCode || "",
    customerName: booking.name || "",
    phone: booking.phone || "",
    city: booking.city || "",
    village: booking.village || "",
    address: booking.address || "",
    device: booking.device || "",
    brand: booking.brand || "",
    problem: booking.problem || "",
    technicianId: extra.technicianId || "",
    technicianName: extra.technicianName || "",
    opsUserId: user?.uid || "",
    opsUserName: user?.name || "",
    priority: extra.priority || "عادي",
    scheduledAt: extra.scheduledAt || "",
    status: extra.technicianId ? "تم تعيين الفني" : "جديد",
    statusHistory: [{ status: "جديد", at: new Date().toISOString(), by: user?.name || "" }],
    createdAt: serverTimestamp(),
    createdBy: user?.uid || null,
    updatedAt: serverTimestamp(),
    updatedBy: user?.uid || null
  };
  const ref = await addDoc(collection(db, "work_orders"), data);
  await updateBooking(booking.id, { status: "تم إنشاء أمر شغل", workOrderId: ref.id, workOrderCode: woCode }, user, woCode);
  await logActivity(user, "إنشاء أمر شغل", woCode, `${booking.orderCode} — ${booking.device}`);
  return { id: ref.id, ...data };
}

export async function listWorkOrders(user, max = 300) {
  return sessionGet("work_orders:" + max + ":" + ((user && user.uid) || ""), () => listWorkOrdersRaw(user, max));
}
async function listWorkOrdersRaw(user, max = 300) {
  let q;
  if (user?.role === "tech") {
    q = query(collection(db, "work_orders"), where("technicianId", "==", user.uid), orderBy("createdAt", "desc"), limit(max));
  } else {
    q = query(collection(db, "work_orders"), orderBy("createdAt", "desc"), limit(max));
  }
  const res = await getDocs(q);
  return res.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function updateWorkOrder(id, patch, user, note = "") {
  const ref = doc(db, "work_orders", id);
  const snap = await getDoc(ref);
  const prev = snap.exists() ? snap.data() : {};
  const history = Array.isArray(prev.statusHistory) ? prev.statusHistory.slice() : [];
  if (patch.status && patch.status !== prev.status) {
    history.push({ status: patch.status, at: new Date().toISOString(), by: user?.name || "" });
    patch.statusHistory = history;
  }
  await updateDoc(ref, { ...patch, updatedAt: serverTimestamp(), updatedBy: user?.uid || null });
  await logActivity(user, patch.status ? "تغيير حالة" : "تعديل أمر شغل", prev.woCode || id, note || patch.status || "");
}

/* ---------------- technicians / users ---------------- */
export async function listUsers() {
  return sessionGet("users", listUsersRaw);
}
async function listUsersRaw() {
  const res = await getDocs(collection(db, "users"));
  return res.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listTechnicians() {
  const res = await getDocs(query(collection(db, "users"), where("role", "==", "tech")));
  return res.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/* ---------------- dashboard ---------------- */
export async function dashboardStats(user) {
  // الأرقام الكلية بالعدّ المباشر من فايرستور — مش محسوبة على أول ٣٠٠ سجل
  let totalBookings = 0, newBookings = 0;
  try {
    const all = await getCountFromServer(collection(db, "bookings"));
    totalBookings = all.data().count;
    const nw = await getCountFromServer(query(collection(db, "bookings"), where("status", "==", "جديد")));
    newBookings = nw.data().count;
  } catch (e) {
    const bookings = await listBookings(300);
    totalBookings = bookings.length; newBookings = bookings.filter((b) => b.status === "جديد").length;
  }
  const wos = await listWorkOrders(user, 300);
  const today = wos.filter((w) => {
    const t = w.createdAt?.toDate ? w.createdAt.toDate() : null;
    if (!t) return false;
    const n = new Date();
    return t.toDateString() === n.toDateString();
  });
  const active = wos.filter((w) => !["تم إغلاق الطلب", "ملغي"].includes(w.status));
  const done = wos.filter((w) => w.status === "تم إغلاق الطلب");
  const late = wos.filter((w) => {
    if (["تم إغلاق الطلب", "ملغي"].includes(w.status)) return false;
    const t = w.createdAt?.toDate ? w.createdAt.toDate() : null;
    return t && (Date.now() - t.getTime()) > 3 * 86400000;
  });
  return {
    newBookings,
    totalBookings,
    active: active.length,
    today: today.length,
    done: done.length,
    late: late.length,
    wos
  };
}


/** استيراد حجوزات الشيت — مفتاح «كود الطلب»، إعادة التشغيل آمنة */
export async function importSheetBookings(user) {
  const res = await fetch("../seed/bookings.json?x=" + Date.now());
  const rows = await res.json();
  // منع التكرار بكود الطلب + التليفون مع بعض: الشيت فيه أكواد مكررة لعميلين مختلفين
  const key = (code, phone) => String(code || "") + "|" + String(phone || "").replace(/\D/g, "");
  const all = await listBookings(500);
  const existing = new Set(all.map((b) => key(b.orderCode, b.phone)).filter((k) => k !== "|"));
  // أكواد قديمة اتشالت من العرض بعد إعادة الترقيم — مايصحش ترجع تاني كحجز جديد
  const retired = new Set();
  for (const b of all) for (const h of (b.codeHistory || [])) if (h && h.from) retired.add(String(h.from));
  let added = 0, skippedRetired = 0;
  for (const r of rows) {
    if (!r.orderCode || existing.has(key(r.orderCode, r.phone))) continue;
    if (retired.has(String(r.orderCode))) { skippedRetired++; continue; }
    const customer = await upsertCustomer(r.phone, {
      name: r.name, city: r.city || "", village: r.village || "", address: r.address || ""
    }, user);
    await addDoc(collection(db, "bookings"), {
      orderCode: r.orderCode, customerCode: r.customerCode || customer?.code || "",
      customerId: customer?.id || "", name: r.name, phone: r.phone,
      city: r.city || "", village: r.village || "", address: r.address || "",
      device: r.device || "", problem: r.problem || "", notes: r.notes || "",
      preferredTime: r.preferredTime || "", heardFrom: r.heardFrom || "",
      source: r.source || "order", referralCode: r.referralCode || "",
      status: r.status || "جديد", sheetDate: r.dateText || "", syncState: "imported",
      createdAt: serverTimestamp(), createdBy: user?.uid || null, updatedAt: serverTimestamp()
    });
    existing.add(key(r.orderCode, r.phone)); added++;
  }
  await logActivity(user, "استيراد حجوزات", "bookings", "أضيف " + added + (skippedRetired ? " — متخطى (كود قديم بعد الترقيم) " + skippedRetired : ""));
  return added;
}


export async function nextTechNumber() {
  const ref = doc(db, "counters", "tech");
  return await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const seq = snap.exists() ? (snap.data().seq || 0) + 1 : 1;
    tx.set(ref, { seq, updatedAt: serverTimestamp() }, { merge: true });
    return seq;
  });
}
