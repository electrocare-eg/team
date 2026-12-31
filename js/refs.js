/* المراجع الفنية — أعطال التكييف، رموز الإلكترونيات، ومضات الكروت، جدول المكثف، والصفحات المرجعية.
   كل حاجة معروضة زي ما هي من الداتا المستخرجة، والناقص بيتقال إنه ناقص مش بيتخمّن. */
import { el, arNum, openSheet, loadingState, emptyState } from "./ui.js?v=125";

let DATA = null;
async function load() {
  if (DATA) return DATA;
  const r = await fetch("./seed/refs.json?v=125");
  DATA = await r.json();
  return DATA;
}
const strip = (s) => String(s || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const BLINK_LABEL = { ac_inv: "تكييف إنفرتر", wm_led: "غسالة (ليد)", fridge_inv: "ثلاجة إنفرتر" };
const PROSE_LABEL = {
  ac_circuit_diagrams: "مخططات دوائر التكييف", fridge_terminal_wiring: "أطراف توصيل الثلاجة",
  fridge_test_mode: "تيست مود الثلاجة", pcb_diagrams_ics: "مخططات ومكوّنات الكروت",
  washing_board_wiring_guide: "دليل توصيل كارتة الغسالة", washing_door_lock_terminals: "أطراف لوك باب الغسالة",
  washing_test_mode: "تيست مود الغسالة", washing_wiring_diagrams: "مخططات توصيل الغسالة",
  washing_bearings_seals: "أرقام البلى والأويل سيل",
};

export async function renderRefs(ME) {
  const page = el("div", { class: "page" }, loadingState());
  const d = await load();
  let tab = "err";
  let q = "";

  const draw = () => {
    const chips = [["err", "أعطال التكييف"], ["elec", "رموز الإلكترونيات"], ["blink", "ومضات الكروت"],
      ["cond", "جدول المكثف"], ["prose", "صفحات مرجعية"]].map(([k, label]) =>
      el("button", { class: "chip" + (tab === k ? " on" : ""), onclick: () => { tab = k; q = ""; draw(); } }, label));

    let body = el("div", {});
    if (tab === "err") {
      const rows = (d.errors || []).filter((e) => !q || (e.code + " " + e.title + " " + e.unit).toLowerCase().includes(q.toLowerCase()));
      body = el("div", {},
        el("div", { class: "search" }, el("input", { placeholder: "دوّر بكود أو عطل", value: q, oninput: (e) => { q = e.target.value; draw(); } })),
        ...(rows.length ? rows.map((e) => el("button", { class: "card tap block", style: "width:100%;text-align:right", onclick: () => openSheet("عطل " + e.code, e.unit || "", () => el("div", {},
          el("div", { class: "card" }, el("h3", {}, e.title || e.code),
            el("div", { class: "tiny", style: "margin-top:4px" }, "الكود: " + (e.code || "—") + " · " + (e.tech || "") + " · " + (e.shape || ""))),
          el("div", { class: "card" }, el("div", { class: "tiny", style: "font-weight:700" }, "التشخيص والفحص"),
            el("div", { class: "muted", style: "margin-top:6px" }, strip(e.desc))),
          e.specs ? el("div", { class: "card", style: "background:#F4F7FA" },
            el("div", { class: "tiny", style: "font-weight:700" }, "مواصفات/قراءات مذكورة"),
            el("div", { class: "tiny", style: "margin-top:4px" }, e.specs)) : null,
          el("div", { class: "card" }, el("div", { class: "tiny", style: "font-weight:700" }, "الماركات"),
            el("div", { class: "tiny", style: "margin-top:4px" }, String(e.brand || "").split(",").filter(Boolean).join(" · ")))
        )) },
          el("div", { class: "row between" },
            el("div", {}, el("h3", {}, (e.code || "—") + " · " + (e.title || "")),
              el("div", { class: "tiny" }, [e.unit, e.tech].filter(Boolean).join(" · "))),
            el("span", { class: "pill" }, "تفاصيل"))))
          : [emptyState("مفيش عطل بالبحث ده.")]));
    } else if (tab === "elec") {
      const rows = (d.electronics || []).filter((x) => !q || ((x.ar || "") + " " + (x.en || "") + " " + (x.codes || []).join(" ") + " " + (x.kw || "")).toLowerCase().includes(q.toLowerCase()));
      body = el("div", {},
        el("div", { class: "search" }, el("input", { placeholder: "دوّر باسم المكوّن أو الكود (R, C, IC…)", value: q, oninput: (e) => { q = e.target.value; draw(); } })),
        el("div", { class: "tiny", style: "margin:6px 0" }, arNum(rows.length) + " مكوّن"),
        ...(rows.length ? rows.map((x) => el("div", { class: "card" },
          el("div", { class: "row between" },
            el("div", {}, el("h3", {}, x.ar || x.en || "—"),
              el("div", { class: "tiny" }, [x.en, (x.codes || []).join(" / ")].filter(Boolean).join(" · "))),
            el("span", { class: "pill" }, (x.codes || [])[0] || "—")),
          x.d ? el("div", { class: "muted", style: "margin-top:6px" }, x.d) : null))
          : [emptyState("مفيش مكوّن بالبحث ده.")]));
    } else if (tab === "blink") {
      body = el("div", {}, ...Object.entries(d.blink || {}).map(([dev, nodes]) => el("div", {},
        el("div", { class: "section-title" }, BLINK_LABEL[dev] || dev),
        ...Object.entries(nodes).map(([n, txt]) => el("div", { class: "card" },
          el("div", { class: "row between" }, el("h3", {}, arNum(n) + " ومضة"), el("span", { class: "pill" }, "كود")),
          el("div", { class: "muted", style: "margin-top:6px" }, txt))))));
    } else if (tab === "cond") {
      const c = d.condenser || { headers: [], sub: [], rows: [] };
      body = el("div", {},
        el("div", { class: "card", style: "background:#FFF6E5" },
          el("div", { class: "tiny", style: "font-weight:700" }, "الجدول زي ما هو في المصدر"),
          el("div", { class: "tiny", style: "margin-top:4px" }, "المصدر فيه صف عنوانين (رئيسي + فرعي) وصفوف البيانات فيها قيمتين زيادة عن عدد العناوين — فمش هخمّن أي خانة تقابل أي رقم. الأرقام معروضة بترتيبها.")),
        el("div", { class: "card" },
          el("div", { class: "tiny", style: "font-weight:700" }, "العناوين: " + (c.headers || []).join(" · ")),
          el("div", { class: "tiny", style: "margin-top:4px" }, "العنوان الفرعي: " + (c.sub || []).join(" · "))),
        ...(c.rows || []).map((r) => el("div", { class: "card" },
          el("div", { class: "row between" }, el("h3", {}, r[0]), el("span", { class: "pill" }, "موديل")),
          el("div", { class: "tiny", style: "margin-top:6px;direction:ltr;text-align:left" }, r.slice(1).join("  |  ")))));
    } else {
      body = el("div", {}, ...Object.entries(d.prose || {}).map(([k, v]) => el("button", {
        class: "card tap block", style: "width:100%;text-align:right",
        onclick: () => openSheet(PROSE_LABEL[k.replace(".html", "")] || k, "مرجع", () => el("div", {},
          el("div", { class: "card" }, el("div", { class: "muted", style: "white-space:pre-wrap;line-height:1.7" }, strip(v.text) || "النص فاضي في المصدر.")))),
      }, el("h3", {}, PROSE_LABEL[k.replace(".html", "")] || k),
        el("div", { class: "tiny" }, arNum((v.text || "").length) + " حرف"))));
    }

    page.replaceChildren(
      el("button", { class: "back", onclick: () => location.hash = "#/dx" }, "→ رجوع للمكتبة"),
      el("h2", { class: "title" }, "المراجع الفنية"),
      el("div", { class: "subtitle" }, arNum((d.errors || []).length) + " عطل تكييف · " + arNum((d.electronics || []).length) + " رمز إلكتروني · " + arNum(Object.keys(d.blink || {}).length) + " جدول ومضات · " + arNum((d.prose || [] && Object.keys(d.prose || {}).length)) + " صفحة مرجعية"),
      el("div", { class: "card", style: "background:#FDE8E8" },
        el("div", { class: "tiny", style: "font-weight:700" }, "⚠️ أقسام ناقصة في الملف"),
        el("div", { class: "tiny", style: "margin-top:4px" }, "الترموستات (٨٠) وقاعدة الغازات/مقاسات الكابيلاري **فاضيين** في الملف اللي وصلني — مش موجودين خالص، فمفيش أداة ليهم. محتاجين الملف الكامل أو الصور.")),
      el("div", { class: "chips" }, ...chips),
      body,
      el("div", { class: "tiny", style: "margin-top:12px" }, "المصدر: " + (d.source || "—"))
    );
  };
  draw();
  return page;
}
