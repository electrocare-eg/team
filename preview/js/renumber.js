/* إعادة ترقيم الحجوزات — قرار بلال: الترقيم يبدأ من ٨٤٧ وعدد «عشوائي» مقصود (ثغرة إعلانية) */
import { db, collection, doc, getDocs, query, orderBy, limit, updateDoc, setDoc, where, serverTimestamp } from "./fb.js?v=543";
import { logActivity } from "./store.js?v=543";

export const ORDER_SEQ_START = 847;

export const pad4 = (n) => String(n).padStart(4, "0");
export const ym = () => { const d = new Date(); return String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, "0"); };

const tsOf = (b) => {
  const c = b && b.createdAt;
  if (!c) return 0;
  if (typeof c.seconds === "number") return c.seconds;
  if (typeof c.toMillis === "function") return c.toMillis() / 1000;
  const d = new Date(c);
  return isNaN(d.getTime()) ? 0 : d.getTime() / 1000;
};

/** البادئة (EC-2612) بتتحفظ زي ما هي — بس آخر ٤ أرقام هي اللي بتتغير */
const prefixOf = (code) => {
  const parts = String(code || "").split("-").filter(Boolean);
  return parts.length >= 2 ? parts[0] + "-" + parts[1] : "EC-" + ym();
};

/** خطة الترقيم: الأقدم الأول، تسلسل من start، من غير أي تكرار */
export function buildRenumberPlan(bookings, start = ORDER_SEQ_START) {
  const sorted = [...bookings].sort((a, b) => (tsOf(a) - tsOf(b)) || String(a.orderCode || "").localeCompare(String(b.orderCode || "")) || String(a.id).localeCompare(String(b.id)));
  const used = new Set();
  const plan = [];
  let seq = start;
  for (const b of sorted) {
    let code = prefixOf(b.orderCode) + "-" + pad4(seq);
    while (used.has(code)) { seq++; code = prefixOf(b.orderCode) + "-" + pad4(seq); }
    used.add(code);
    plan.push({ id: b.id, name: b.name || "", phone: b.phone || "", device: b.device || "",
      from: b.orderCode || "", to: code, seq, createdAt: b.createdAt || null, booking: b });
    seq++;
  }
  const lastSeq = seq - 1;
  const duplicates = plan.length - new Set(plan.map((p) => p.to)).size;
  return { plan, lastSeq, duplicates, unchanged: plan.filter((p) => p.from === p.to).length };
}

export async function loadAllBookings(max = 500) {
  const res = await getDocs(query(collection(db, "bookings"), orderBy("createdAt", "desc"), limit(max)));
  return res.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/**
 * تنفيذ إعادة الترقيم. dryRun = معاينة بس من غير أي كتابة.
 * - الكود القديم بيتشال من العرض ويتحفظ في codeHistory + ملاحظة داخلية على الحجز
 * - أوامر الشغل المرتبطة بيتحدث فيها orderCode (الـ WO code نفسه ما بيتغيرش — معرّف ثابت)
 * - عداد الحجوزات بيتظبط على آخر رقم عشان الجاي يكمل بعده
 * - العملية كلها بتتسجل في سجل النشاط
 */
export async function renumberBookings(user, start = ORDER_SEQ_START, dryRun = true) {
  const bookings = await loadAllBookings(500);
  const { plan, lastSeq, duplicates } = buildRenumberPlan(bookings, start);
  if (dryRun) return { dryRun: true, plan, lastSeq, duplicates, total: bookings.length };
  if (duplicates > 0) throw new Error("فيه تكرار في الخطة — التنفيذ اتوقف");

  const stamp = new Date().toISOString();
  const changes = [];
  let moved = 0, woTouched = 0;

  for (const p of plan) {
    const b = p.booking;
    if (p.from === p.to) continue;
    const history = Array.isArray(b.codeHistory) ? b.codeHistory.slice() : [];
    history.push({ from: p.from, to: p.to, at: stamp, by: user?.name || user?.email || "", reason: "إعادة ترقيم — قرار بلال" });
    const noteLine = "كود قديم: " + (p.from || "بدون") + " — اتشال من العرض عند إعادة الترقيم (" + stamp.slice(0, 10) + ")";
    const internalNote = [b.internalNote, noteLine].filter(Boolean).join(" | ");
    await updateDoc(doc(db, "bookings", p.id), {
      orderCode: p.to, codeHistory: history, internalNote,
      renumberedAt: stamp, renumberedBy: user?.name || user?.email || "",
      updatedAt: serverTimestamp(), updatedBy: user?.uid || null
    });
    moved++;
    changes.push({ field: "orderCode", from: p.from || "بدون", to: p.to });

    // أوامر الشغل اللي كانت مربوطة بالكود القديم
    if (p.from) {
      const wos = await getDocs(query(collection(db, "work_orders"), where("orderCode", "==", p.from))).catch(() => null);
      if (wos && !wos.empty) {
        for (const w of wos.docs) {
          const wd = w.data();
          const wHist = Array.isArray(wd.codeHistory) ? wd.codeHistory.slice() : [];
          wHist.push({ from: p.from, to: p.to, at: stamp, by: user?.name || "", reason: "إعادة ترقيم الحجز" });
          await updateDoc(doc(db, "work_orders", w.id), {
            orderCode: p.to, codeHistory: wHist, updatedAt: serverTimestamp(), updatedBy: user?.uid || null
          });
          woTouched++;
        }
      }
    }
  }

  // العداد يمشي من آخر رقم
  await setDoc(doc(db, "counters", "order"), { month: ym(), seq: lastSeq, updatedAt: serverTimestamp() }, { merge: true });

  await logActivity(user, "إعادة ترقيم الحجوزات", "bookings",
    "اتوترقم " + moved + " حجز من " + start + " لـ " + lastSeq + " · أوامر شغل اتحدثت: " + woTouched, changes);

  // تحقق أخير: مفيش كود مكرر
  const after = await loadAllBookings(500);
  const codes = after.map((b) => b.orderCode).filter(Boolean);
  const dup = codes.length - new Set(codes).size;
  return { dryRun: false, moved, woTouched, lastSeq, start, total: after.length, duplicates: dup,
    codes: after.map((b) => ({ code: b.orderCode, name: b.name, phone: b.phone })).sort((x, y) => String(x.code).localeCompare(String(y.code))) };
}
