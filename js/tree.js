/* شجرة الأعراض — كلها من ملف الباندل المحلي (seed/diag/symptoms.json). مفيش أي طلب شبكة وقت الاستخدام. */
import { el, arNum, appbar, emptyState, loadingState } from "./ui.js?v=420";

let TR = null, TRP = null, EX = null, EXP = null;

function kbTree() {
  if (TR) return Promise.resolve(TR);
  if (!TRP) {
    TRP = fetch("./seed/diag/symptoms.json?v=420")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { TR = j; return j; })
      .catch(() => { TRP = null; return null; });
  }
  return TRP;
}

function kbNames() {
  if (EX) return Promise.resolve(EX);
  if (!EXP) {
    EXP = fetch("./seed/diag/kb_extra.json?v=420")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j) return null;
        EX = { S: (i) => (typeof i === "number" ? j.s[i] || "" : ""), devices: j.devices || {} };
        return EX;
      })
      .catch(() => { EXP = null; return null; });
  }
  return EXP;
}

const shortDev = (name) => String(name || "").split("(")[0].split("/")[0].trim();

/* نص طويل بيتقسم لسطور مقروءة بدل بلوك واحد */
const lines = (arr) => (arr || []).filter(Boolean);

export async function renderDiagTree(symId) {
  const t = await kbTree();
  if (!t) return el("div", { class: "page" }, appbar("شجرة الأعراض", "#/diag"), emptyState("ملف الأعراض مش محمّل — افتحه مرة واحدة والنت شغال."));
  const names = await kbNames();
  const label = (k) => shortDev(names ? names.S((names.devices[k] || {}).name) : "") || k;

  if (!symId) return renderList(t, label, names);

  const sy = (t.symptoms || []).find((s) => s.id === symId);
  if (!sy) return el("div", { class: "page" }, appbar("شجرة الأعراض", "#/diag/tree"), emptyState("العَرَض ده مش موجود في الملف."));

  const page = el("div", { class: "page" });
  const feed = el("div", { class: "tree-feed" });

  const push = (node) => { feed.append(node); feed.scrollTop = feed.scrollHeight; };

  const bubble = (text, kind) => el("div", { class: "chat-b " + (kind || "bot") }, el("bdi", { dir: "auto", class: "bidi" }, text));

  const showNode = (nodeId) => {
    const node = (sy.nodes || {})[nodeId];
    if (!node) { push(bubble("العقدة دي مش موجودة في الملف.")); return; }
    if (node.type === "question") {
      push(el("div", { class: "chat-b bot" },
        el("bdi", { dir: "auto", class: "bidi" }, node.text || ""),
        ...(node.options || []).map((o) => el("button", {
          class: "chat-opt",
          onclick: (ev) => {
            /* بعد ما تجاوب، أزرار السؤال ده بتتقفل — المسار يفضل خط واحد */
            [...(ev.currentTarget.parentElement || ev.currentTarget).querySelectorAll(".chat-opt")].forEach((b) => { b.disabled = true; });
            push(bubble(o.label, "me"));
            if (o.goto) {
              /* انتقال لعَرَض تاني — بنسيب مسار رجوع واضح للعَرَض اللي كنا فيه */
              const back = sy.id;
              push(el("button", {
                class: "chat-opt tree-back",
                onclick: () => { location.hash = "#/diag/tree/" + encodeURIComponent(back); },
              }, el("bdi", { dir: "auto", class: "bidi" }, "↩ رجوع للعَرَض اللي قبله")));
              location.hash = "#/diag/tree/" + encodeURIComponent(o.goto);
              return;
            }
            showNode(o.next);
          },
        }, el("bdi", { dir: "auto", class: "bidi" }, o.label)))));
      return;
    }
    push(resultCard(node));
  };

  const listBlock = (title, arr) => (arr && arr.length
    ? el("div", { class: "tree-block" },
        el("div", { class: "tree-h" }, title),
        ...arr.map((x) => el("div", { class: "tree-li" }, el("bdi", { dir: "auto", class: "bidi" }, x))))
    : null);

  const resultCard = (r) => {
    const kind = r.parts_kind || (r.parts && r.parts.length ? "model" : "none");
    const partsBlock = kind === "model" && (r.parts || []).length
      ? listBlock("القطع", r.parts)
      : kind === "type_only" && (r.part_types || []).length
        ? el("div", { class: "tree-block" },
            el("div", { class: "tree-h" }, "نوع القطعة"),
            ...r.part_types.map((x) => el("div", { class: "tree-li" }, el("bdi", { dir: "auto", class: "bidi" }, x))),
            el("div", { class: "tree-note" }, "مفيش قطعة محددة مسجلة للنوع ده — النوع بس."))
        : null;
    return el("div", { class: "tree-card" },
      el("div", { class: "tree-t" }, el("bdi", { dir: "auto", class: "bidi" }, r.title || "النتيجة")),
      listBlock("الأسباب", r.cause_texts && r.cause_texts.length ? r.cause_texts : r.causes),
      listBlock("خطوات الفحص", r.steps),
      listBlock("الإصلاح", r.fix),
      partsBlock);
  };

  const startId = (() => {
    const first = (sy.nodes || {})[sy.start];
    /* سطر السلامة بيتعرض مرة واحدة فوق الشجرة، مش عقدة في كل مرة */
    if (first && first.type === "question" && t.safety && String(first.text || "").trim() === String(t.safety).trim()) {
      return (first.options && first.options[0] && first.options[0].next) || null;
    }
    return sy.start;
  })();

  const from = new URLSearchParams((location.hash.split("?")[1] || "")).get("from");
  page.append(appbar("شجرة الأعراض", "#/diag/tree"),
    el("div", { class: "t-meta", style: "margin:-2px 0 6px" }, el("bdi", { dir: "auto", class: "bidi" }, sy.title || "")),
    t.safety ? el("div", { class: "tree-safety" }, el("bdi", { dir: "auto", class: "bidi" }, "سلامة أولًا: " + t.safety)) : null,
    feed);
  if (startId) showNode(startId); else push(bubble("الشجرة دي مفيهاش بداية مسجلة."));
  return page;
}

function renderList(t, label, names) {
  const page = el("div", { class: "page" });
  const list = el("div", {});
  const input = el("input", { class: "tree-search", placeholder: "دوّر على عَرَض…", dir: "auto" });
  const chips = el("div", { class: "tree-chips" });
  let machine = "", q = "";

  /* كل أنواع الأجهزة بتظهر كفلتر — عشان اللي مفيهوش شجرة يتقال عليه بالنص، مش يختفي */
  const machines = names
    ? Object.keys(names.devices)
    : [...new Set((t.symptoms || []).flatMap((s) => s.machines || []))];

  const draw = () => {
    const qn = q.trim().toLowerCase();
    const rows = (t.symptoms || []).filter((s) => {
      if (machine && !(s.machines || []).includes(machine)) return false;
      if (!qn) return true;
      const hay = [s.title, s.subtitle, ...(s.keywords || [])].join(" ").toLowerCase();
      return hay.includes(qn);
    });
    const none = machine && !qn ? "الجهاز ده لسه مفيهوش شجرة أعراض في البانل الحالي." : "مفيش عَرَض بالاسم ده.";
    list.replaceChildren(
      rows.length
        ? el("div", { class: "tree-count" }, arNum(rows.length) + " عَرَض")
        : emptyState(none),
      ...rows.map((s) => el("button", {
        class: "ds-card tap block", style: "width:100%;text-align:right;margin-bottom:10px",
        onclick: () => { location.hash = "#/diag/tree/" + encodeURIComponent(s.id); },
      },
        el("div", { class: "t-title" }, el("bdi", { dir: "auto", class: "bidi" }, s.title || "")),
        s.subtitle ? el("div", { class: "t-meta" }, el("bdi", { dir: "auto", class: "bidi" }, s.subtitle)) : null,
        el("div", { class: "tree-dev" }, el("bdi", { dir: "auto", class: "bidi" }, (s.machines || []).map(label).join(" · "))))));
  };

  const chipRow = [["", "كل الأجهزة"], ...machines.map((m) => [m, label(m)])];
  for (const [k, name] of chipRow) {
    chips.append(el("button", {
      class: "tree-chip" + (k === machine ? " on" : ""),
      onclick: (ev) => {
        machine = k;
        [...chips.children].forEach((c) => c.classList.remove("on"));
        ev.currentTarget.classList.add("on");
        draw();
      },
    }, el("bdi", { dir: "auto", class: "bidi" }, name)));
  }
  input.addEventListener("input", () => { q = input.value; draw(); });

  page.append(appbar("شجرة الأعراض", "#/diag"),
    el("div", { class: "t-meta", style: "margin:-2px 0 8px" }, "اختار عَرَض، وجاوب سؤالين — توصل لأسباب وخطوات فحص وقطع."),
    input, chips, list);
  draw();
  return page;
}
