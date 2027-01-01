/* مسارات إضافية — أشجار التشخيص اللي جاية من تطبيق رموز أعطال غسالات ١.٠.٠.
   دي مسارات على مستوى الماركة، مش مربوطة بموديل، وبتتعرض لوحدها تحت «مسارات إضافية»
   لحد ما بلال يقرر يعتمدها أو يدمجها. ممنوع تتدمج تلقائي مع مسارات قاعدة التشخيص. */
import { el, arNum, openSheet } from "./ui.js?v=prev27";

export function allTrees(data) {
  return ((data && data.symptomTrees && data.symptomTrees.trees) || []);
}

export function treesFor(data, applianceName) {
  const trees = allTrees(data);
  if (!applianceName) return trees;
  return trees.filter((t) => (t.Appliance_Names_AR || []).includes(applianceName));
}

export function findTree(data, id) {
  return allTrees(data).find((t) => t.id === id) || null;
}

/* بلوك جاهز يتحط في صفحة الجهاز أو في شيت أمر الشغل */
export function extraPathsSection(data, applianceName, opts = {}) {
  const trees = treesFor(data, applianceName);
  const box = el("div", {});
  box.append(
    el("div", { class: "section-title" }, "مسارات إضافية"),
    el("div", { class: "card", style: "background:#FFF6E5" },
      el("div", { class: "tiny", style: "font-weight:700" }, "مسارات ماركة — منفصلة عن مسارات قاعدة التشخيص"),
      el("div", { class: "tiny", style: "margin-top:4px" }, "مسارات جاهزة، مش مربوطة بموديل معيّن ومش مدمجة مع مسارات قاعدة التشخيص. الفني بيستخدمها كدليل أسئلة، والقرار النهائي بالاختبار."))
  );
  if (!trees.length) {
    box.append(el("div", { class: "card" }, el("div", { class: "muted" }, "مفيش مسارات إضافية للجهاز ده.")));
    return box;
  }
  box.append(el("div", {}, ...trees.map((t) => el("div", { class: "card" },
    el("div", { class: "row between" },
      el("div", {},
        el("h3", {}, t.title),
        el("div", { class: "tiny" }, [t.subtitle, arNum(Object.keys(t.nodes || {}).length) + " خطوة"].filter(Boolean).join(" · "))),
      el("button", { class: "btn primary sm", onclick: () => openTree(t, data) }, "ابدأ")),
    (t.keywords || []).length ? el("div", { class: "tiny", style: "margin-top:6px" }, "كلمات مفتاحية: " + t.keywords.join(" · ")) : null,
    el("div", { class: "tiny", style: "margin-top:4px" }, "الأجهزة: " + (t.Appliance_Names_AR || []).join(" · ")),
    t.Source_Document ? el("div", { class: "tiny", style: "margin-top:2px;color:#7e8ea1" }, "المصدر: " + t.Source_Document) : null
  ))));
  return box;
}

export function openTree(tree, data) {
  const safety = tree.Safety || (data && data.symptomTrees && data.symptomTrees.safety) || "";
  const state = { tree, nodeId: tree.start, trail: [], answers: [] };
  const node = () => (state.tree.nodes || {})[state.nodeId] || null;

  openSheet("مسار: " + tree.title, [tree.subtitle, (tree.Appliance_Names_AR || []).join(" · ")].filter(Boolean).join(" · "), (close) => {
    const body = el("div", {});

    const go = (opt) => {
      if (opt.goto) {
        const next = findTree(data, opt.goto);
        if (next) {
          state.trail.push({ treeId: state.tree.id, nodeId: state.nodeId });
          state.answers.push(opt.label);
          state.tree = next;
          state.nodeId = next.start;
          draw();
          return;
        }
      }
      if (opt.next && (state.tree.nodes || {})[opt.next]) {
        state.trail.push({ treeId: state.tree.id, nodeId: state.nodeId });
        state.answers.push(opt.label);
        state.nodeId = opt.next;
        draw();
      }
    };

    const back = () => {
      const prev = state.trail.pop();
      if (!prev) return;
      state.answers.pop();
      const t = findTree(data, prev.treeId);
      if (t) { state.tree = t; state.nodeId = prev.nodeId; }
      draw();
    };

    const restart = () => { state.nodeId = state.tree.start; state.trail = []; state.answers = []; draw(); };

    const draw = () => {
      const kids = [];
      if (safety) {
        kids.push(el("div", { class: "card", style: "background:#FDE8E8" },
          el("div", { class: "tiny", style: "font-weight:700" }, "⚠️ السلامة أولًا"),
          el("div", { class: "tiny", style: "margin-top:4px" }, safety)));
      }
      kids.push(el("div", { class: "card", style: "background:#F4F7FA" },
        el("h3", {}, state.tree.title),
        el("div", { class: "tiny" }, (state.tree.Appliance_Names_AR || []).join(" · ")),
        el("div", { class: "tiny", style: "margin-top:4px" }, "مسار استرشادي من التطبيق — مش تشخيص نهائي، أكد باختبار أو قياس قبل تغيير أي قطعة.")));

      if (state.answers.length) {
        kids.push(el("div", { class: "card" },
          el("div", { class: "tiny", style: "font-weight:700" }, "إجاباتك"),
          el("div", { class: "tiny", style: "margin-top:4px" }, state.answers.join(" ← "))));
      }

      const n = node();
      if (!n) {
        kids.push(el("div", { class: "card" }, el("div", { class: "muted" }, "الخطوة دي مش موجودة في الشجرة.")));
      } else if (n.type === "question") {
        kids.push(el("div", { class: "card" },
          el("h3", {}, n.text || ""),
          n.hint ? el("div", { class: "tiny", style: "margin-top:6px;color:#5c6b7a" }, n.hint) : null,
          el("div", { style: "margin-top:10px" }, ...(n.options || []).map((o) =>
            el("button", { class: "btn ghost block", style: "margin-bottom:8px;justify-content:flex-start;text-align:right", onclick: () => go(o) }, o.label)))));
      } else if (n.type === "result") {
        kids.push(el("div", { class: "card", style: "border:2px solid #2ED9C3" },
          el("h3", {}, n.title || "نتيجة"),
          ...(n.causes || []).length ? [el("div", { class: "tiny", style: "margin-top:8px;font-weight:700" }, "الأسباب المحتملة"),
            el("ul", { style: "margin:4px 18px 0;padding:0" }, ...(n.causes || []).map((c) => el("li", { class: "tiny" }, c)))] : [],
          ...(n.steps || []).length ? [el("div", { class: "tiny", style: "margin-top:8px;font-weight:700" }, "خطوات الفحص"),
            el("ul", { style: "margin:4px 18px 0;padding:0" }, ...(n.steps || []).map((c) => el("li", { class: "tiny" }, c)))] : [],
          ...(n.fix || []).length ? [el("div", { class: "tiny", style: "margin-top:8px;font-weight:700" }, "الإصلاح"),
            el("ul", { style: "margin:4px 18px 0;padding:0" }, ...(n.fix || []).map((c) => el("li", { class: "tiny" }, c)))] : [],
          ...(n.parts || []).length ? [el("div", { class: "tiny", style: "margin-top:8px;font-weight:700" }, "القطع المطلوبة"),
            el("div", { class: "tiny" }, n.parts.join(" · "))] : []));
        kids.push(el("div", { class: "tiny", style: "margin-top:8px" }, "لو النتيجة مش مطابقة للجهاز، ارجع خطوة وجرب إجابة تانية — المسار مش تشخيص نهائي."));
      }

      const actions = [];
      if (state.trail.length) actions.push(el("button", { class: "btn ghost sm", onclick: back }, "→ رجعت خطوة"));
      actions.push(el("button", { class: "btn ghost sm", onclick: restart }, "من الأول"));
      kids.push(el("div", { class: "actions", style: "margin-top:10px" }, ...actions));

      body.replaceChildren.apply(body, kids);
    };
    draw();
    return body;
  });
}
