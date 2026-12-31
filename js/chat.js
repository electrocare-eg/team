/* منطق محادثة التشخيص — كله من الباندل، مفيش أي API.
   المبدأ: مفيش تشخيص نهائي من غير اختبار يأكده، ومفيش مطابقة بالاسم المشابه.
   الفهم: تطبيع عربي → كلمات + نفي + أرقام ووحدات موحّدة → مطابقة على نصوص الباندل نفسها. */

/* ================= ١) تطبيع ================= */
const AR = "٠١٢٣٤٥٦٧٨٩";
const FA = "۰۱۲۳۴۵۶۷۸۹";

export const digits = (s) => String(s ?? "").replace(/[٠-٩۰-۹]/g, (d) => {
  const i = AR.indexOf(d);
  if (i >= 0) return String(i);
  const j = FA.indexOf(d);
  return j >= 0 ? String(j) : d;
});

/* كلمة واحدة بعد التطبيع: تشكيل · أ/إ/آ → ا · ة → ه · ى → ي · ؤ/ئ · حروف مكررة */
export const wNorm = (w) => String(w ?? "").toLowerCase()
  .replace(/[\u064B-\u0652\u0670\u0653-\u0655\u0640]/g, "")
  .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
  .replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/ء/g, "")
  .replace(/([^\d\s])\1+/g, "$1");

/* نص كامل بعد التطبيع */
export const norm = (s) => String(digits(s))
  .split(/[^\p{L}\p{N}.°Ωµ\/]+/u)
  .map(wNorm).filter(Boolean).join(" ");

/* ---- الأرقام والوحدات: «١٢ أوم» = «12Ω» = «12 ohm» ---- */
const UNITS = [
  [/^(?:كيلو\s*اوم|كيلو\s*ohm|k\s*ohm|kohm|k\s*ω|kω)$/, 1000, "Ω"],
  [/^(?:ميجا\s*اوم|ميجا\s*ohm|mega\s*ohm|m\s*ω|mω)$/, 1e6, "Ω"],
  [/^(?:اوم|ohm|ω)$/, 1, "Ω"],
  [/^(?:فولت|فولت\s*(?:ac|dc)|volt|v|v\s*(?:ac|dc))$/, 1, "V"],
  [/^(?:امبير|ampere|amp|a)$/, 1, "A"],
  [/^(?:وات|واط|watt|w)$/, 1, "W"],
  [/^(?:درجه\s*فهرنهايت|فهرنهايت|°فهرنهايت|°f|fahrenheit)$/, 1, "°F"],
  [/^(?:درجه\s*مئويه|مئوي|°م|°c|celsius)$/, 1, "°C"],
  [/^(?:لفه\s*\/?\s*دقيقه|rpm)$/, 1, "rpm"],
  [/^(?:ميكرو\s*فراد|µf|uf)$/, 1, "µF"],
  [/^(?:nf|نف)$/, 1, "nF"],
  [/^(?:جالون\s*\/?\s*دقيقه|gpm)$/, 1, "gpm"],
];

const fmtNum = (v) => {
  const r = Math.round(v * 1000) / 1000;
  return Number.isInteger(r) ? String(r) : String(r);
};

function unitFor(phrase) {
  const p = phrase.trim();
  if (!p) return null;
  for (const [re, mult, unit] of UNITS) if (re.test(p)) return { mult, unit };
  return null;
}

/* ---- النفي: «مش بتعصر» = «مابتعصرش» ≠ «بتعصر» ---- */
const NEG = new Set(["مش", "ما", "لا", "مفيش", "بدون", "غير", "مو", "ملوش", "معدش", "منغير"]);
const CONJ = new Set(["و", "او", "ثم", "بس", "لكن", "ولا", "كمان", "بردو", "ايضا"]);

/* كلمات مالة معنى في المطابقة — النفي مش منها */
const STOP = new Set(("من في علي عن الي الى مع او و ثم لكن بس كده كدا اوي جدا نفس بعد قبل " +
  "دلوقتي حالا بردو كمان ايضا بتاع حاجه كان كانت يكون ده دي دا كل الجهاز جهاز عند عندي فيه فيها " +
  "عايز عاوز").split(/\s+/).map(wNorm));

const isNum = (w) => /^-?\d+(?:[.,]\d+)?$/.test(w);

/* تحويل النص لمصفوفة كلمات: {w, neg, num} */
export function tokenize(text) {
  const raw = String(digits(text)).split(/[^\p{L}\p{N}.°Ωµ\/]+/u).filter(Boolean);
  const out = [];
  let neg = false;
  for (let i = 0; i < raw.length; i++) {
    const word = wNorm(raw[i]);
    if (!word) continue;
    if (NEG.has(word)) { neg = true; continue; }
    if (CONJ.has(word)) { neg = false; continue; }
    if (isNum(word)) {
      const val = parseFloat(word.replace(",", "."));
      /* رقم + وحدة (كلمة أو كلمتين) → قيمة واحدة بوحدة واحدة */
      let unit = null, used = 1;
      for (const span of [2, 1]) {
        const phrase = raw.slice(i + 1, i + 1 + span).map(wNorm).join(" ").trim();
        if (!phrase) continue;
        const u = unitFor(phrase);
        if (u) { unit = u; used = span + 1; break; }
      }
      if (unit) {
        out.push({ w: "#" + fmtNum(val * unit.mult) + unit.unit, neg, num: true });
        i += used - 1;
      } else {
        out.push({ w: "#" + fmtNum(val), neg, num: true });
      }
      continue;
    }
    if (word.length < 3) continue;
    if (STOP.has(word)) continue;
    if (!out.some((t) => t.w === word && t.neg === neg)) out.push({ w: word, neg, num: false });
  }
  return out;
}

/* ================= ٢) جذر خفيف (من كلمات الباندل نفسها) ================= */
const PRE = ["وال", "بال", "كال", "فال", "ال", "لل", "وب", "ول", "فب"];
const PRE1 = ["ب", "ت", "ي", "ن", "م", "و"];
const SUF = ["ه", "ها", "هم", "هن", "ين", "ون", "ات", "يه", "ك", "كم", "نا", "ت"];

export function stem(w) {
  let s = w;
  for (const p of PRE) if (s.startsWith(p) && s.length - p.length >= 3) { s = s.slice(p.length); break; }
  for (const p of PRE1) if (s.startsWith(p) && s.length - 1 >= 3) { s = s.slice(1); break; }
  for (const suf of SUF) if (s.endsWith(suf) && s.length - suf.length >= 3) { s = s.slice(0, -suf.length); break; }
  return s;
}

/* مسافة تعديل بسيطة — للهجات والكتابة الغلط (تلاجه/ثلاجه، مكروويف/ميكرويف) */
export function lev(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

/* ================= ٣) فهرس الأعراض ================= */
export function buildIndex(symptoms) {
  const syms = [];
  for (const sy of (symptoms || [])) {
    const texts = [sy.symptom, sy.symptom_colloquial, ...(sy.aliases || [])].filter(Boolean);
    const aliases = texts.map((t) => tokenize(t)).filter((a) => a.length);
    const bag = new Map();
    const put = (map, tok, weight) => {
      const e = map.get(tok.w) || { pos: 0, neg: 0 };
      if (tok.neg) e.neg += weight; else e.pos += weight;
      map.set(tok.w, e);
    };
    for (const a of aliases) for (const t of a) put(bag, t, 1);
    /* كلمات الأسباب نفسها — بتساعد لو الفني وصف العطل مش العَرَض */
    const cbag = new Map();
    for (const c of (sy.causes || [])) {
      for (const t of tokenize([c.cause, c.part, c.category, c.check].filter(Boolean).join(" "))) put(cbag, t, 1);
    }
    syms.push({ key: sy.symptom_key, name: sy.symptom_colloquial || sy.symptom || "", sy, aliases, bag, cbag, stems: new Map(), cstems: new Map() });
  }
  const df = new Map();
  for (const s of syms) for (const w of s.bag.keys()) df.set(w, (df.get(w) || 0) + 1);
  const cdf = new Map();
  for (const s of syms) for (const w of s.cbag.keys()) cdf.set(w, (cdf.get(w) || 0) + 1);
  const N = Math.max(syms.length, 1);
  const idfOf = (w) => Math.log(1 + N / (1 + (df.get(w) || 1)));
  const maxIdf = Math.max(1, ...[...df.keys()].map(idfOf));
  for (const s of syms) {
    s.idf = new Map();
    for (const w of s.bag.keys()) s.idf.set(w, idfOf(w));
    for (const w of s.bag.keys()) {
      const st = stem(w);
      if (!s.stems.has(st)) s.stems.set(st, []);
      s.stems.get(st).push(w);
    }
    s.cidf = new Map();
    for (const w of s.cbag.keys()) s.cidf.set(w, Math.log(1 + N / (1 + (cdf.get(w) || 1))));
    for (const w of s.cbag.keys()) {
      const st = stem(w);
      if (!s.cstems.has(st)) s.cstems.set(st, []);
      s.cstems.get(st).push(w);
    }
  }
  const maxCidf = Math.max(1, ...[...cdf.keys()].map((w) => Math.log(1 + N / (1 + (cdf.get(w) || 1)))));
  return { syms, n: syms.length, maxIdf, maxCidf };
}

/* وزن كلمة استعلام جوه عَرَض: 1 مطابقة · 0.65 جذر · -0.6 نفي معاكس · 0.5 كتابة قريبة */
function hitWeight(bag, stems, tok, fuzzy) {
  const e = bag.get(tok.w);
  if (e) {
    if (tok.neg ? e.neg : e.pos) return 1;
    if (tok.neg ? e.pos : e.neg) return -0.6;
  }
  const cands = stems.get(stem(tok.w));
  if (cands && cands.length) {
    for (const w of cands) {
      const e2 = bag.get(w);
      if (!e2) continue;
      if (tok.neg ? e2.neg : e2.pos) return 0.65;
      if (tok.neg ? e2.pos : e2.neg) return -0.4;
    }
  }
  if (fuzzy && tok.w.length >= 4) {
    for (const [w, e2] of bag) {
      if (Math.abs(w.length - tok.w.length) > 1) continue;
      if (lev(w, tok.w) > 1) continue;
      if (tok.neg ? e2.neg : e2.pos) return 0.5;
      if (tok.neg ? e2.pos : e2.neg) return -0.3;
    }
  }
  return 0;
}

function scoreSymptom(s, q, maxIdf) {
  const content = q.filter((t) => !t.num);
  if (!content.length) return { score: 0, cov: 0, phrase: 0, cause: 0, penalty: 0 };
  const idfOf = (w) => Math.max(0.3, (s.idf.get(w) || maxIdf * 0.4) / maxIdf);
  let wsum = 0, msum = 0, pen = 0;
  for (const tok of content) {
    const w = idfOf(tok.w);
    wsum += w;
    const h = hitWeight(s.bag, s.stems, tok, true);
    if (h > 0) msum += w * h;
    else if (h < 0) pen += w * -h;
  }
  const cov = wsum ? msum / wsum : 0;
  /* أقرب صيغة عَرَض: قد إيه كلمات الصيغة موجودة في الشكوى اللي الفني كتبها */
  const inQuery = (t) => content.some((tok) => {
    if (tok.neg !== t.neg) return false;
    if (tok.w === t.w) return true;
    if (stem(tok.w) === stem(t.w)) return true;
    if (tok.w.length >= 4 && t.w.length >= 4 && lev(tok.w, t.w) <= 1) return true;
    return false;
  });
  let phrase = 0;
  for (const a of s.aliases) {
    if (a.length < 2) continue;
    let hit = 0, tot = 0;
    for (const t of a) {
      const w = idfOf(t.w);
      tot += w;
      if (inQuery(t)) hit += w;
    }
    if (!tot) continue;
    const spec = Math.min(1, 0.55 + a.length / 8);
    const r = (hit / tot) * spec;
    if (r > phrase) phrase = r;
  }
  let csum = 0, cw = 0;
  for (const tok of content) {
    const w = Math.max(0.25, (s.cidf && s.cidf.get(tok.w) || (maxIdf || 1) * 0.3) / (maxIdf || 1));
    cw += w;
    const h = hitWeight(s.cbag, s.cstems, tok, true);
    if (h > 0) csum += w * h;
  }
  const cause = cw ? csum / cw : 0;
  const alias = 0.6 * cov + 0.4 * phrase;
  const score = 0.88 * alias + 0.12 * cause - 0.4 * (wsum ? pen / wsum : 0);
  return { score: Math.max(0, score), cov, phrase, cause, penalty: pen };
}

/* ================= ٤) مطابقة الشكوى ================= */
export function matchComplaint(text, index) {
  const q = tokenize(text);
  const content = q.filter((t) => !t.num);
  const empty = { query: q, symptoms: [], hits: [], best: 0, weak: true, ambiguous: false, candidates: [] };
  if (!content.length || !index || !index.syms.length) return empty;
  const scored = index.syms
    .map((s) => ({ s, ...scoreSymptom(s, q, index.maxIdf) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  if (!scored.length) return empty;

  const best = scored[0].score;
  const top = scored[0];
  const second = scored[1] || null;
  const weak = best < 0.45 || content.length < 2;
  const ambiguous = !weak && !!second && second.score >= 0.40 && (best - second.score) < 0.09;

  const rank = (sym, s, i) => {
    const causes = (sym.sy.causes || []).map((c, j) => {
      const toks = tokenize([c.cause, c.part, c.check].filter(Boolean).join(" "));
      let sc = 0;
      for (const t of content) {
        if (toks.some((x) => x.w === t.w || stem(x.w) === stem(t.w))) sc += 1;
      }
      return { cause: c, score: sc, order: j };
    });
    causes.sort((a, b) => b.score - a.score || a.order - b.order);
    return { key: sym.key, name: sym.name, score: s, causes: causes.map((c) => ({ cause: c.cause, score: c.score })) };
  };

  const symptoms = scored.slice(0, 4).map((x, i) => rank(x.s, x.score, i));
  return {
    query: q,
    symptoms,
    best,
    weak,
    ambiguous,
    candidates: scored.slice(0, weak ? 5 : 3).map((x) => ({ key: x.s.key, name: x.s.name, score: x.score })),
    hits: symptoms[0] ? symptoms[0].causes : [],
  };
}

/* ================= ٥) اسم الجهاز من الكتابة ================= */
/* بترجع مطابقة واحدة، أو ambiguous لو الكلمة قريبة من أكتر من جهاز (وقتها نسأل) */
export function matchDevice(text, devices) {
  const q = norm(text);
  const qw = q.split(" ").filter((w) => w.length >= 3);
  const out = { key: null, name: "", score: 0, ambiguous: false, candidates: [] };
  if (!qw.length || !devices || !devices.length) return out;

  const sim = (a, b) => {
    if (a === b) return 1;
    if (stem(a) === stem(b)) return 0.9;
    const tol = Math.min(2, Math.max(1, Math.floor(b.length / 3)));
    if (b.length >= 4 && a.length >= 4 && lev(a, b) <= tol) return 0.85;
    return 0;
  };

  const scored = [];
  for (const d of devices) {
    const nw = norm(d.name).split(" ").filter(Boolean);
    /* نوع الجهاز = أول كلمة في الشكوى، وباقي الكلمات بتفرّق بين الأنواع */
    const head = Math.max(0, ...nw.map((n) => sim(qw[0], n)));
    let rest = 0;
    if (qw.length > 1) {
      let acc = 0;
      for (const w of qw.slice(1)) acc += Math.max(0, ...nw.map((n) => sim(w, n)));
      rest = acc / (qw.length - 1);
    }
    const score = qw.length > 1 ? 0.65 * head + 0.35 * rest : head;
    if (head > 0 && score > 0) scored.push({ key: d.key, name: d.name, score });
  }
  scored.sort((a, b) => b.score - a.score);
  if (!scored.length) return out;
  const top = scored[0];
  const near = scored.filter((x) => top.score - x.score < 0.06);
  if (near.length > 1) return { ...out, score: top.score, ambiguous: true, candidates: near.slice(0, 4) };
  return { ...out, key: top.key, name: top.name, score: top.score, candidates: [top] };
}

/* ================= ٦) رد مكتوب بدل زرار ================= */
/* «ايوه» · «تمام» · «مفيش» … بنقارنها بنص الاختيارات اللي في الباندل نفسه */
export function matchOption(text, options) {
  const q = tokenize(text);
  if (!q.length) return null;
  const scored = (options || []).map((o, i) => {
    const label = typeof o === "string" ? o : (o.option || o.label || "");
    const toks = tokenize(label);
    if (!toks.length) return { o, i, score: 0 };
    let hit = 0;
    for (const t of q) {
      if (toks.some((x) => x.w === t.w || (t.neg === x.neg && stem(x.w) === stem(t.w)))) hit += 1;
      else if (t.w.length >= 3 && toks.some((x) => x.w.length >= 3 && lev(x.w, t.w) <= 1)) hit += 0.7;
    }
    const covQ = hit / q.length;
    const covL = Math.min(1, hit / Math.max(1, Math.min(toks.length, 3)));
    return { o, i, score: 0.6 * covQ + 0.4 * covL };
  }).sort((a, b) => b.score - a.score);
  const top = scored[0];
  const second = scored[1];
  if (!top || top.score < 0.55) return null;
  if (second && top.score - second.score < 0.15) return null;
  return top.o;
}

/* ================= ٧) تقسيم الفقاعة ================= */
/* فقاعة = سطر أو سطرين. النص الطويل بيتقسم رسايل قصيرة. */
export function splitBubbles(text, max = 105) {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  if (!t) return [];
  if (t.length <= max) return [t];
  const parts = t.split(/(?<=[.!؟])\s+|(?<=،)\s+/u).filter(Boolean);
  const out = [];
  let buf = "";
  for (const p of parts) {
    if (!buf) buf = p;
    else if ((buf + " " + p).length <= max) buf += " " + p;
    else { out.push(buf); buf = p; }
  }
  if (buf) out.push(buf);
  /* أي جزء لسه طويل: نقطعه على أقرب مسافة */
  const fin = [];
  for (const p of out) {
    if (p.length <= max * 1.6) { fin.push(p); continue; }
    let rest = p;
    while (rest.length > max * 1.6) {
      let cut = rest.lastIndexOf(" ", Math.round(max * 1.2));
      if (cut < 20) cut = Math.round(max * 1.2);
      fin.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) fin.push(rest);
  }
  return fin.slice(0, 4);
}

/* ================= ٨) القراءة والحكم ================= */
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
