/* دليلك الفني — مقالات تيست مود من ctecnhician (غسالات وثلاجات) بالنص والصور ونص الصور المستخرج.
   كل حاجة من المصدر؛ نص الصورة مكتوب إنه OCR مستخرج مش تعديل يدوي. */
import { el, arNum, openSheet, loadingState, emptyState } from "./ui.js?v=130";

let DATA = null;
async function load() {
  if (DATA) return DATA;
  const r = await fetch("./seed/testmode.json?v=130");
  DATA = await r.json();
  return DATA;
}
const KIND = { washing: "غسالة", fridge: "ثلاجة / فريزر" };
const nAr = (s) => String(s || "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").toLowerCase();

function renderText(text) {
  const box = el("div", {});
  for (const raw of String(text || "").split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("##")) box.append(el("div", { class: "section-title", style: "margin-top:10px" }, line.replace(/^#+\s*/, "")));
    else if (line.startsWith("#")) box.append(el("h3", {}, line.replace(/^#+\s*/, "")));
    else box.append(el("div", { class: "muted", style: "margin-top:4px;line-height:1.7" }, line));
  }
  return box;
}

function openPost(p) {
  openSheet(p.title || "مقال", [KIND[p.kind] || "", (p.brands || []).join(" · "), (p.models || []).join(" · ")].filter(Boolean).join(" · "), () => el("div", {},
    el("div", { class: "card" },
      el("div", { class: "tiny", style: "font-weight:700" }, p.title || ""),
      el("div", { class: "tiny", style: "margin-top:4px" }, [KIND[p.kind], p.published, p.universal ? "عام لكل الماركات" : ""].filter(Boolean).join(" · ")),
      (p.brands || []).length ? el("div", { class: "tiny" }, "الماركات: " + p.brands.join(" · ")) : null,
      (p.models || []).length ? el("div", { class: "tiny" }, "الموديلات: " + p.models.join(" · ")) : null,
      p.url ? el("div", { class: "tiny" }, el("a", { href: p.url, target: "_blank", rel: "noopener" }, "المقال الأصلي")) : null),
    el("div", { class: "card" }, renderText(p.text)),
    el("div", { class: "section-title" }, "صور المقال (" + arNum((p.images || []).length) + ")"),
    ...(p.images || []).map((im, i) => el("div", { class: "card" },
      el("div", { class: "tiny", style: "font-weight:700;margin-bottom:6px" }, "صورة " + arNum(i + 1)),
      el("img", { src: "./" + im.f, alt: "صورة " + (i + 1), loading: "lazy", style: "width:100%;border-radius:10px;background:#eef2f6" }),
      im.d
        ? el("div", { style: "margin-top:8px" },
            el("div", { class: "row between" },
              el("div", { class: "tiny", style: "font-weight:700;color:#0f7a5a" }, "وصف القطعة"),
              im.d.section ? el("span", { class: "pill" }, im.d.section) : null),
            el("div", { class: "tiny", style: "font-weight:700;margin-top:6px" }, im.d.title || ""),
            ...[["النوع", im.d.type], ["عدد الأطراف", im.d.pins], ["ألوان الأسلاك", im.d.colors],
                ["ترتيب الأطراف", im.d.order], ["الكتابة الظاهرة", im.d.text], ["ملاحظة فنية", im.d.note]]
              .filter(([, v]) => v).map(([k, v]) => el("div", { style: "margin-top:4px" },
                el("div", { class: "tiny", style: "color:#5c6b7a;font-weight:700" }, k),
                el("div", { class: "tiny", style: "line-height:1.6" }, v))))
        : im.ocr
          ? el("div", { style: "margin-top:8px" },
              el("div", { class: "tiny", style: "font-weight:700;color:#0f7a5a" }, "نص الصورة"),
              el("div", { class: "tiny", style: "white-space:pre-wrap;line-height:1.6;margin-top:4px" }, im.ocr))
          : el("div", { class: "tiny", style: "margin-top:6px;color:#9a6200" }, "نص الصورة لسه مستخرجش — الصورة نفسها هي المرجع.")))
  ));
}

export async function renderTechGuide(ME) {
  const page = el("div", { class: "page" }, loadingState());
  const d = await load();
  const posts = d.posts || [];
  let kind = "washing", brand = "", q = "";

  const draw = () => {
    const inKind = posts.filter((p) => p.kind === kind);
    const brands = [...new Set(inKind.flatMap((p) => p.brands || []))].sort();
    const universal = inKind.filter((p) => p.universal);
    let list = inKind.filter((p) => (!brand || (p.brands || []).includes(brand)) && (brand || !p.universal || true));
    if (brand) list = inKind.filter((p) => (p.brands || []).includes(brand));
    else list = inKind;

    const nq = nAr(q);
    if (nq) {
      list = posts.filter((p) => nAr(p.title).includes(nq) || nAr(p.text).includes(nq) ||
        (p.images || []).some((im) => nAr(im.ocr).includes(nq) ||
          (im.d && nAr(Object.values(im.d).join(" ")).includes(nq))));
    }

    const brandSel = el("select", {});
    brandSel.append(el("option", { value: "" }, "كل ماركات " + (KIND[kind] || "")));
    for (const b of brands) brandSel.append(el("option", { value: b }, b + " (" + arNum(inKind.filter((p) => (p.brands || []).includes(b)).length) + ")"));
    brandSel.value = brand;
    brandSel.addEventListener("change", (e) => { brand = e.target.value; draw(); });

    page.replaceChildren(
      el("button", { class: "back", onclick: () => location.hash = "#/dx" }, "→ رجوع للمكتبة"),
      el("h2", { class: "title" }, "دليلك الفني"),
      el("div", { class: "subtitle" }, arNum(posts.length) + " مقال · " + arNum(posts.reduce((n, p) => n + (p.images || []).length, 0)) + " صورة · تيست مود وتشخيص من المصدر"),
      el("div", { class: "chips" },
        el("button", { class: "chip" + (kind === "washing" ? " on" : ""), onclick: () => { kind = "washing"; brand = ""; draw(); } }, "غسالة"),
        el("button", { class: "chip" + (kind === "fridge" ? " on" : ""), onclick: () => { kind = "fridge"; brand = ""; draw(); } }, "ثلاجة / فريزر")),
      el("div", { class: "search" }, el("input", { placeholder: "بحث في كل المقالات (نص أو نص صورة)", value: q, oninput: (e) => { q = e.target.value; draw(); } })),
      el("div", { style: "margin:8px 0" }, brandSel),
      el("div", { class: "tiny" }, arNum(list.length) + " مقال"),
      ...(list.length ? list.map((p) => el("button", { class: "card tap block", style: "width:100%;text-align:right", onclick: () => openPost(p) },
        el("div", { class: "row between" },
          el("div", {}, el("h3", {}, p.title || "—"),
            el("div", { class: "tiny" }, [(p.brands || []).slice(0, 3).join(" · "), p.universal ? "عام" : "", arNum((p.images || []).length) + " صورة"].filter(Boolean).join(" · "))),
          el("span", { class: "pill" }, KIND[p.kind] || "")))) : [emptyState("مفيش مقال بالبحث ده.")]),
      el("div", { class: "tiny", style: "margin-top:12px" }, "المصدر: " + (d.source || "—"))
    );
  };
  draw();
  return page;
}
