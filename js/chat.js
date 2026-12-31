/* منطق محادثة التشخيص — كله من الباندل، مفيش أي API.
   المبدأ: مفيش تشخيص نهائي من غير اختبار يأكده، ومفيش مطابقة بالاسم المشابه. */

export const norm = (s) => String(s || "")
  .replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
  .replace(/[ًٌٍَُِّْ]/g, "").replace(/[ـ]/g, "")
  .toLowerCase().trim();

/* كلمات مالة معنى في البحث — مش بندوّر بيها */
const STOP = new Set(("من في على عن الي الى مع او و ثم لكن بس مش مفيش ما لا مش شغال شغاله بي بتبت بت " +
  "الجهاز جهاز عندي فيه فيها فيه عند عندى كان كانت يكون بتاع حاجه حاجة كده كدا اوي جدا جداا " +
  "عايز عاوز نفس كل بعد قبل دلوقتي حالا بردو كمان ايضا كمان").split(/\s+/).map(norm));

export function tokens(text) {
  const out = [];
  const parts = norm(text).split(/[^ء-ي0-9a-z]+/);
  for (const p of parts) {
    if (!p || p.length < 3) continue;
    if (STOP.has(p)) continue;
    if (!out.includes(p)) out.push(p);
  }
  return out;
}

/* فهرس أسباب جهاز واحد: نص كل سبب + كلمات الأعراض (عشان «مش بتعصر» توصل للعَرَض الصح) */
export function buildIndex(symptoms) {
  const docs = [];
  for (const sy of (symptoms || [])) {
    const symWords = tokens([sy.symptom, sy.symptom_colloquial, (sy.aliases || []).join(" ")].join(" "));
    for (const c of (sy.causes || [])) {
      const text = [c.cause, c.part, c.category, c.check].filter(Boolean).join(" ");
      docs.push({
        symptomKey: sy.symptom_key,
        symptomName: sy.symptom_colloquial || sy.symptom || "",
        cause: c,
        symWords,
        words: tokens(text),
      });
    }
  }
  /* وزن الكلمة: اللي بتظهر في أسباب قليلة بيفرق أكتر */
  const df = new Map();
  for (const d of docs) for (const w of d.words) df.set(w, (df.get(w) || 0) + 1);
  for (const d of docs) {
    d.idf = new Map();
    for (const w of d.words) d.idf.set(w, Math.log(1 + docs.length / (1 + (df.get(w) || 1))));
  }
  return { docs, n: docs.length };
}

/* مطابقة الشكوى على أسباب الجهاز. بترجع مرتبة، والمطابقة الضعيفة معناها نسأل مش نخمّن */
export function matchComplaint(text, index) {
  const q = tokens(text);
  if (!q.length || !index || !index.docs.length) return { query: q, hits: [], best: 0, weak: true };
  const scored = [];
  for (const d of index.docs) {
    let s = 0, hitWords = 0;
    for (const w of q) {
      if (d.idf.has(w)) { s += d.idf.get(w); hitWords++; }
      else if (d.symWords.includes(w)) { s += 0.9; hitWords++; }
    }
    if (s > 0) scored.push({ doc: d, score: s, hitWords });
  }
  scored.sort((a, b) => b.score - a.score || b.hitWords - a.hitWords);
  /* نفس العَرَض بيتجمع: أقوى سبب في كل عَرَض */
  const bySymptom = new Map();
  for (const h of scored) {
    const k = h.doc.symptomKey;
    if (!bySymptom.has(k)) bySymptom.set(k, []);
    bySymptom.get(k).push(h);
  }
  const top = [...bySymptom.values()].map((list) => ({ symptomKey: list[0].doc.symptomKey, symptomName: list[0].doc.symptomName, score: list[0].score, causes: list }));
  top.sort((a, b) => b.score - a.score);
  const best = top.length ? top[0].score : 0;
  const strongHits = scored.filter((h) => h.hitWords >= 1).length;
  return { query: q, symptoms: top, hits: scored, best, weak: best < 2.2 || strongHits === 0 };
}

/* مدى القبول من نص السماحية: «5.4–6.5» · «5.4 - 6.5» · «±5%» مش مدى */
export function parseRange(tolerance, value) {
  const t = String(tolerance || "").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  const m = t.match(/(-?\d+(?:[.,]\d+)?)\s*(?:–|-|—|الى|إلى)\s*(-?\d+(?:[.,]\d+)?)/);
  if (m) {
    const lo = parseFloat(m[1].replace(",", "."));
    const hi = parseFloat(m[2].replace(",", "."));
    if (Number.isFinite(lo) && Number.isFinite(hi)) return { lo: Math.min(lo, hi), hi: Math.max(lo, hi) };
  }
  return null;
}

/* حكم القراءة: in · out · unclear. مفيش حكم من غير مدى معروف */
export function judge(reading, range) {
  const raw = String(reading || "").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/,/g, ".");
  const num = parseFloat((raw.match(/-?\d+(?:\.\d+)?/) || [])[0]);
  if (!Number.isFinite(num)) return { verdict: "unclear", why: "مفيش رقم في القراءة" };
  if (!range) return { verdict: "unclear", why: "مفيش مدى معروف للقياس ده" };
  if (num < range.lo || num > range.hi) return { verdict: "out", why: "بره المدى " + range.lo + "–" + range.hi, value: num };
  return { verdict: "in", why: "جوه المدى " + range.lo + "–" + range.hi, value: num };
}

/* الحكم النهائي: ممنوع من غير اختبار أكّد */
export function verdict(state) {
  if (state.confirmed) return { final: true, text: "ده العطل — اتأكد بالقياس" };
  if (state.ruledOut && state.ruledOut.size && state.hypotheses && state.hypotheses.length === state.ruledOut.size) {
    return { final: false, text: "كل الاحتمالات اللي عندنا اتشطبت — راجع الجهاز من الأول" };
  }
  return { final: false, text: "أقرب احتمال لسه محتاج تأكيد بقياس" };
}
