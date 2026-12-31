/* تدريب واختبار — بنك الأسئلة الفنية (٢١٩٢ سؤال، منها ٢٠٦٧ قابلة للتقييم).
   الاختبار بيتم بالكامل في المتصفح، والنتيجة بتتسجل في Firestore كملف تدريب للفني. */
import { el, arNum, toast, openSheet, loadingState, emptyState } from "./ui.js?v=153";
import { db, collection, addDoc, getDocs, query, where, limit, serverTimestamp } from "./fb.js?v=153";
import { logActivity } from "./store.js?v=153";

let BANK = null;
async function loadBank() {
  if (BANK) return BANK;
  const r = await fetch("./seed/questions.json?v=153");
  BANK = await r.json();
  return BANK;
}
const graded = (qs) => qs.filter((q) => typeof q.a === "number" && q.a >= 0 && q.a <= 3);
const shuffle = (arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pct = (c, t) => (t ? Math.round((c / t) * 100) : 0);

async function saveAttempt(ME, meta, total, correct, wrongIds) {
  const rec = {
    userId: ME.uid, userName: ME.name || ME.email || "", role: ME.role || "",
    category: meta.cat, categoryName: meta.catName, level: meta.level, levelName: meta.levelName,
    total, correct, percent: pct(correct, total), wrongIds: wrongIds.slice(0, 100),
    createdAt: serverTimestamp(),
  };
  try {
    await addDoc(collection(db, "quizAttempts"), rec);
    return { saved: true, where: "quizAttempts" };
  } catch (e) {
    // القاعدة رافضة المجموعة الجديدة → بنسجل المحاولة في سجل النشاط (مسموح) + على الجهاز
    try {
      await logActivity(ME, "quiz_attempt", meta.catName + " · " + (meta.levelName || "شامل"),
        "نتيجة " + correct + "/" + total + " (" + pct(correct, total) + "%)",
        { quiz: true, category: meta.cat, level: meta.level, total, correct, percent: pct(correct, total), wrongIds: wrongIds.slice(0, 100) });
      var logged = true;
    } catch (_) { var logged = false; }
    try {
      const key = "ec_quiz_attempts";
      const local = JSON.parse(localStorage.getItem(key) || "[]");
      local.unshift({ ...rec, createdAt: new Date().toISOString(), local: true });
      localStorage.setItem(key, JSON.stringify(local.slice(0, 50)));
    } catch (_) {}
    return { saved: !!logged, where: logged ? "activity_logs" : "local", error: e && (e.code || e.message) };
  }
}

async function loadAttempts(ME) {
  const canSeeAll = ME.role === "admin" || ME.role === "ops";
  let rows = [];
  try {
    const q1 = canSeeAll
      ? query(collection(db, "quizAttempts"), limit(100))
      : query(collection(db, "quizAttempts"), where("userId", "==", ME.uid), limit(50));
    const snap = await getDocs(q1);
    rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (e) {
    console.warn("quiz attempts read failed", e);
  }
  try {
    const snap2 = await getDocs(query(collection(db, "activity_logs"), limit(200)));
    const acts = snap2.docs.map((d) => d.data()).filter((a) => a.action === "quiz_attempt" && a.changes && a.changes.quiz);
    for (const a of acts) {
      if (!canSeeAll && a.userId !== ME.uid) continue;
      rows.push({ id: "act-" + (a.createdAt && a.createdAt.seconds ? a.createdAt.seconds : Math.random()), userId: a.userId,
        userName: a.userName, categoryName: a.target, levelName: "", total: a.changes.total, correct: a.changes.correct,
        percent: a.changes.percent, createdAt: a.createdAt });
    }
  } catch (e) { console.warn("activity fallback read failed", e); }
  let local = [];
  try { local = (JSON.parse(localStorage.getItem("ec_quiz_attempts") || "[]")).filter((x) => canSeeAll || x.userId === ME.uid); } catch (_) {}
  const seen = new Set(rows.map((r) => r.id));
  rows = rows.concat(local.map((r, i) => ({ id: "local-" + i, ...r, local: true })));
  rows.sort((a, b) => {
    const ta = a.createdAt && a.createdAt.toDate ? a.createdAt.toDate().getTime() : new Date(a.createdAt || 0).getTime();
    const tb = b.createdAt && b.createdAt.toDate ? b.createdAt.toDate().getTime() : new Date(b.createdAt || 0).getTime();
    return tb - ta;
  });
  return { rows, canSeeAll };
}

function runQuiz(ME, questions, meta, onDone) {
  const answers = new Array(questions.length).fill(null);
  let i = 0;
  openSheet("اختبار: " + meta.title, questions.length + " سؤال · " + meta.sub, (close) => {
    const body = el("div", {});
    const draw = () => {
      const q = questions[i];
      const kids = [
        el("div", { class: "card", style: "background:#F4F7FA" },
          el("div", { class: "row between" },
            el("div", { class: "tiny", style: "font-weight:700" }, "سؤال " + arNum(i + 1) + " من " + arNum(questions.length)),
            el("span", { class: "pill" }, meta.levelName || "شامل")),
          el("div", { class: "tiny", style: "margin-top:4px" }, meta.catName)),
        el("div", { class: "card" }, el("h3", {}, q.q)),
      ];
      const opts = el("div", {});
      q.o.forEach((text, idx) => {
        const chosen = answers[i] === idx;
        opts.append(el("button", {
          class: "btn block " + (chosen ? "primary" : "ghost"),
          style: "margin-bottom:8px;text-align:right;justify-content:flex-start;white-space:normal;line-height:1.5",
          onclick: () => { answers[i] = idx; draw(); },
        }, (idx + 1) + ". " + text));
      });
      kids.push(el("div", { class: "card" }, opts));
      const last = i === questions.length - 1;
      kids.push(el("div", { class: "actions" },
        i > 0 ? el("button", { class: "btn ghost sm", onclick: () => { i--; draw(); } }, "→ السابق") : null,
        el("button", {
          class: "btn primary sm", disabled: answers[i] === null ? "" : null,
          onclick: () => {
            if (answers[i] === null) { toast("اختار إجابة الأول", true); return; }
            if (!last) { i++; draw(); return; }
            finish();
          },
        }, last ? "إنهاء وعرض النتيجة" : "التالي")));
      body.replaceChildren.apply(body, kids);
    };

    const finish = async () => {
      let correct = 0;
      const wrong = [];
      questions.forEach((q, idx) => {
        if (answers[idx] === q.a) correct++;
        else wrong.push({ q, chosen: answers[idx] });
      });
      const res = await saveAttempt(ME, meta, questions.length, correct, wrong.map((w) => w.q.id));
      const kids = [
        el("div", { class: "card", style: "border:2px solid #2ED9C3" },
          el("h3", {}, "النتيجة"),
          el("div", { style: "font-size:34px;font-weight:800;margin-top:6px" }, arNum(correct) + " / " + arNum(questions.length)),
          el("div", { class: "tiny" }, "النسبة: " + arNum(pct(correct, questions.length)) + "%"),
          el("div", { class: "tiny", style: "margin-top:6px" }, meta.catName + " · " + (meta.levelName || "شامل")),
          el("div", { class: "tiny", style: "margin-top:6px;color:" + (res.saved ? "#0f7a5a" : "#9a6200") },
            res.saved
              ? (res.where === "quizAttempts" ? "النتيجة اتسجلت في ملفك التدريبي." : "النتيجة اتسجلت في سجل النشاط على السيرفر + على الجهاز.")
              : "النتيجة اتسجلت على الجهاز ده بس — مش قادرة توصل للسيرفر دلوقتي" + (res.error ? " (" + res.error + ")" : ""))),
      ];
      if (wrong.length) {
        kids.push(el("div", { class: "section-title" }, "مراجعة الأسئلة الغلط (" + arNum(wrong.length) + ")"));
        wrong.forEach(({ q, chosen }, n) => {
          kids.push(el("div", { class: "card" },
            el("div", { class: "tiny", style: "font-weight:700" }, arNum(n + 1) + ". " + q.q),
            el("div", { class: "tiny", style: "margin-top:6px;color:#b13232" },
              "إجابتك: " + (chosen === null ? "مفيش إجابة" : q.o[chosen])),
            el("div", { class: "tiny", style: "color:#0f7a5a;font-weight:700" }, "الصح: " + q.o[q.a]),
            q.e ? el("div", { class: "muted", style: "margin-top:6px" }, "الشرح: " + q.e) : null));
        });
      } else {
        kids.push(el("div", { class: "card", style: "background:#E8FBF7" }, el("div", { class: "muted" }, "كل الإجابات صح.")));
      }
      kids.push(el("div", { class: "actions" },
        el("button", { class: "btn ghost sm", onclick: () => { close(); onDone && onDone(); } }, "تمام")));
      body.replaceChildren.apply(body, kids);
    };
    draw();
    return body;
  });
}

export async function renderTraining(ME) {
  const page = el("div", { class: "page" }, loadingState());
  const bank = await loadBank();
  const all = bank.questions || [];
  const usable = graded(all);
  const cats = Object.entries(bank.categories || {});
  const state = { cat: cats[0] ? cats[0][0] : "", level: "", count: 10 };

  const draw = async () => {
    const { rows, canSeeAll } = await loadAttempts(ME);
    const catCount = (c) => usable.filter((q) => q.c === c).length;
    const catQs = () => usable.filter((q) => q.c === state.cat && (!state.level || q.l === state.level));
    const levels = [...new Set(usable.filter((q) => q.c === state.cat).map((q) => q.l))];

    const catSel = el("select", {});
    for (const [k, name] of cats) catSel.append(el("option", { value: k }, name + " (" + arNum(catCount(k)) + ")"));
    catSel.value = state.cat;
    catSel.addEventListener("change", (e) => { state.cat = e.target.value; state.level = ""; draw(); });

    const lvSel = el("select", {});
    lvSel.append(el("option", { value: "" }, "كل المستويات (" + arNum(usable.filter((q) => q.c === state.cat).length) + ")"));
    for (const l of levels) lvSel.append(el("option", { value: l }, (bank.levels[l] || l) + " (" + arNum(usable.filter((q) => q.c === state.cat && q.l === l).length) + ")"));
    lvSel.value = state.level;
    lvSel.addEventListener("change", (e) => { state.level = e.target.value; draw(); });

    const nSel = el("select", {});
    for (const n of [10, 20, 30]) nSel.append(el("option", { value: n }, arNum(n) + " سؤال"));
    nSel.value = state.count;
    nSel.addEventListener("change", (e) => { state.count = Number(e.target.value); });

    const start = (full) => {
      const pool = catQs();
      if (!pool.length) { toast("مفيش أسئلة في الاختيار ده", true); return; }
      const picked = full ? shuffle(pool) : shuffle(pool).slice(0, Math.min(state.count, pool.length));
      const meta = { cat: state.cat, catName: (bank.categories || {})[state.cat] || state.cat,
        level: state.level, levelName: state.level ? (bank.levels[state.level] || state.level) : "كل المستويات",
        title: (bank.categories || {})[state.cat] || state.cat, sub: state.level ? (bank.levels[state.level] || state.level) : "كل المستويات" };
      runQuiz(ME, picked, meta, draw);
    };

    const myRows = canSeeAll ? rows : rows.filter((r) => r.userId === ME.uid);
    const best = myRows.reduce((m, r) => Math.max(m, Number(r.percent) || 0), 0);
    const noKey = all.length - usable.length;

    page.replaceChildren(
      el("button", { class: "back", onclick: () => location.hash = "#/more" }, "→ رجوع"),
      el("h2", { class: "title" }, "تدريب واختبار"),
      el("div", { class: "subtitle" }, arNum(usable.length) + " سؤال جاهز للاختبار · " + arNum(cats.length) + " أقسام · محاولاتك: " + arNum(myRows.length) + " · أعلى نتيجة: " + arNum(best) + "%"),
      el("div", { class: "card" },
        el("div", { class: "tiny", style: "font-weight:700" }, "القسم"), catSel,
        el("div", { class: "tiny", style: "margin-top:8px;font-weight:700" }, "المستوى"), lvSel,
        el("div", { class: "tiny", style: "margin-top:8px;font-weight:700" }, "عدد الأسئلة (الاختبار القصير)"), nSel,
        el("div", { class: "actions", style: "margin-top:10px" },
          el("button", { class: "btn primary sm", onclick: () => start(false) }, "ابدأ اختبار " + arNum(state.count) + " سؤال"),
          el("button", { class: "btn ghost sm", onclick: () => start(true) }, "اختبار كامل للقسم"))),
      noKey > 0 ? el("div", { class: "card", style: "background:#FFF6E5" },
        el("div", { class: "tiny", style: "font-weight:700" }, "⚠️ " + arNum(noKey) + " سؤال مش داخلين الاختبار"),
        el("div", { class: "tiny", style: "margin-top:4px" }, "الأسئلة دي (قسم «بنك شامل») مفيش لها إجابة صحيحة محددة في الملف، فمينفعش تتصحح. مسجلة في البنك ومستنية الإجابة المرجعية من بلال.")) : null,
      el("div", { class: "section-title" }, canSeeAll ? "محاولات الفريق" : "محاولاتي"),
      rows.length ? el("div", {}, ...rows.slice(0, 30).map((r) => el("div", { class: "card" },
        el("div", { class: "row between" },
          el("div", {},
            el("h3", {}, (r.userName || "—") + " · " + arNum(r.correct) + "/" + arNum(r.total)),
            el("div", { class: "tiny" }, (r.categoryName || r.category || "") + " · " + (r.levelName || r.level || "شامل")),
            el("div", { class: "tiny" }, r.createdAt && r.createdAt.toDate ? r.createdAt.toDate().toLocaleString("ar-EG") : String(r.createdAt || "").slice(0, 16))),
          el("span", { class: "pill " + (Number(r.percent) >= 70 ? "done" : "warn") }, arNum(r.percent) + "%"))))) :
        emptyState("مفيش محاولات لسه — ابدأ أول اختبار."),
      el("div", { class: "tiny", style: "margin-top:12px" }, "المصدر: " + (bank.source || "بنك الأسئلة الفنية") + " — كل محاولة بتتسجل باسم الفني ووقتها ونتيجتها.")
    );
  };
  await draw();
  return page;
}
