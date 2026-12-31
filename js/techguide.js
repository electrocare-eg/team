/* دليلك الفني — أرشيف ctecnhician: مقالات تيست مود (بصور محلية + وصف + OCR) وأقسام الموقع (نص كامل، صور lazy من المصدر).
   مفيش دمج بالعنوان: الدمج بالـurl، ومقال واحد مايتكررش. */
import { el, arNum, openSheet, loadingState, emptyState } from "./ui.js?v=132";

let DATA = null;
async function load() {
  if (DATA) return DATA;
  const [tm, ar] = await Promise.all([
    fetch("./seed/testmode.json?v=132").then((r) => r.json()).catch(() => ({ posts: [] })),
    fetch("./seed/archive.json?v=132").then((r) => r.json()).catch(() => ({ posts: [] })),
  ]);
  const byUrl = new Map();
  for (const p of (ar.posts || [])) byUrl.set(p.url, { ...p, kind: null, local: false });
  for (const p of (tm.posts || [])) {
    const prev = byUrl.get(p.url);
    byUrl.set(p.url, { ...(prev || {}), ...p, local: true, labels: (prev && prev.labels) || [] });
  }
  const posts = [...byUrl.values()];
  for (const p of posts) {
    p.images = (p.images || []).map((im) => (typeof im === "string" ? { u: im } : im));
  }
  DATA = { posts, source: "ctechnician.com — تيست مود وأرشيف الموقع، مستخرج ٣١ ديسمبر ٢٠٢٦" };
  return DATA;
}
const KIND = { washing: "غسالة", fridge: "ثلاجة / فريزر" };
const nAr = (s) => String(s || "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").toLowerCase();
const imgSrc = (im) => (im.f ? "./" + im.f : im.u);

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

function photo(im, i) {
  const box = el("div", { class: "card" });
  box.append(el("div", { class: "tiny", style: "font-weight:700;margin-bottom:6px" }, "صورة " + arNum(i + 1)));
  const holder = el("div", { style: "width:100%;min-height:120px;border-radius:10px;background:#eef2f6;display:flex;align-items:center;justify-content:center" },
    el("span", { class: "tiny", style: "color:#7e8ea1" }, "جاري تحميل الصورة…"));
  const img = el("img", { src: imgSrc(im), alt: "صورة " + (i + 1), loading: "lazy",
    style: "width:100%;border-radius:10px;background:#eef2f6;display:none" });
  img.addEventListener("load", () => { img.style.display = "block"; holder.style.display = "none"; });
  img.addEventListener("error", () => { holder.replaceChildren(el("span", { class: "tiny", style: "color:#b13232;padding:8px" }, "الصورة مش راضية تتحمل — افتح المقال الأصلي")); });
  box.append(img, holder);
  if (im.d) {
    box.append(el("div", { style: "margin-top:8px" },
      el("div", { class: "row between" },
        el("div", { class: "tiny", style: "font-weight:700;color:#0f7a5a" }, "وصف القطعة"),
        im.d.section ? el("span", { class: "pill" }, im.d.section) : null),
      el("div", { class: "tiny", style: "font-weight:700;margin-top:6px" }, im.d.title || ""),
      ...[["النوع", im.d.type], ["عدد الأطراف", im.d.pins], ["ألوان الأسلاك", im.d.colors],
          ["ترتيب الأطراف", im.d.order], ["الكتابة الظاهرة", im.d.text], ["ملاحظة فنية", im.d.note]]
        .filter(([, v]) => v).map(([k, v]) => el("div", { style: "margin-top:4px" },
          el("div", { class: "tiny", style: "color:#5c6b7a;font-weight:700" }, k),
          el("div", { class: "tiny", style: "line-height:1.6" }, v)))));
  } else if (im.ocr) {
    box.append(el("div", { style: "margin-top:8px" },
      el("div", { class: "tiny", style: "font-weight:700;color:#0f7a5a" }, "نص الصورة"),
      el("div", { class: "tiny", style: "white-space:pre-wrap;line-height:1.6;margin-top:4px" }, im.ocr)));
  }
  return box;
}

function openPost(p) {
  openSheet(p.title || "مقال", [KIND[p.kind] || "", (p.labels || []).join(" · "), (p.brands || []).join(" · ")].filter(Boolean).join(" · "), () => el("div", {},
    el("div", { class: "card" },
      el("div", { class: "tiny", style: "font-weight:700" }, p.title || ""),
      el("div", { class: "tiny", style: "margin-top:4px" }, [KIND[p.kind], p.published, p.universal ? "عام لكل الماركات" : ""].filter(Boolean).join(" · ")),
      (p.labels || []).length ? el("div", { class: "tiny" }, "الأقسام: " + p.labels.join(" · ")) : null,
      (p.brands || []).length ? el("div", { class: "tiny" }, "الماركات: " + p.brands.join(" · ")) : null,
      p.url ? el("div", { class: "tiny" }, el("a", { href: p.url, target: "_blank", rel: "noopener" }, "المقال الأصلي")) : null),
    el("div", { class: "card" }, renderText(p.text)),
    (p.image_only && !(p.images || []).some((im) => im.ocr))
      ? el("div", { class: "card", style: "background:#FFF6E5" },
          el("div", { class: "tiny", style: "font-weight:700" }, "📷 المحتوى في الصور"),
          el("div", { class: "tiny", style: "margin-top:4px" }, "المقال ده نصه قصير والمحتوى الحقيقي في الصور — النص المستخرج من الصور هيظهر تحت كل صورة أول ما يخلص."))
      : null,
    el("div", { class: "section-title" }, "صور المقال (" + arNum((p.images || []).length) + ")"),
    ...(p.images || []).map((im, i) => photo(im, i))
  ));
}

export async function renderTechGuide(ME) {
  const page = el("div", { class: "page" }, loadingState());
  const d = await load();
  const posts = d.posts || [];
  const labels = [...new Set(posts.flatMap((p) => p.labels || []))].sort();
  let tab = "tm", brand = "", q = "";

  const draw = () => {
    const pool = tab === "tm" ? posts.filter((p) => p.local || p.kind)
      : tab === "all" ? posts
        : posts.filter((p) => (p.labels || []).includes(tab));
    const brands = [...new Set(pool.flatMap((p) => p.brands || []))].sort();
    let list = brand ? pool.filter((p) => (p.brands || []).includes(brand)) : pool;
    const nq = nAr(q);
    if (nq) {
      list = posts.filter((p) => nAr(p.title).includes(nq) || nAr(p.text).includes(nq) ||
        (p.images || []).some((im) => nAr(im.ocr).includes(nq) || (im.d && nAr(Object.values(im.d).join(" ")).includes(nq))));
    }

    const chips = [["tm", "تيست مود (" + arNum(posts.filter((p) => p.local || p.kind).length) + ")"],
      ...labels.map((l) => [l, l + " (" + arNum(posts.filter((p) => (p.labels || []).includes(l)).length) + ")"]),
      ["all", "كل المقالات (" + arNum(posts.length) + ")"]]
      .map(([k, label]) => el("button", { class: "chip" + (tab === k ? " on" : ""), onclick: () => { tab = k; brand = ""; q = ""; draw(); } }, label));

    const brandSel = el("select", {});
    brandSel.append(el("option", { value: "" }, "كل الماركات"));
    for (const b of brands) brandSel.append(el("option", { value: b }, b + " (" + arNum(pool.filter((p) => (p.brands || []).includes(b)).length) + ")"));
    brandSel.value = brand;
    brandSel.addEventListener("change", (e) => { brand = e.target.value; draw(); });

    page.replaceChildren(
      el("button", { class: "back", onclick: () => location.hash = "#/dx" }, "→ رجوع للمكتبة"),
      el("h2", { class: "title" }, "دليلك الفني"),
      el("div", { class: "subtitle" }, arNum(posts.length) + " مقال · " + arNum(labels.length) + " قسم · نص كامل وصور من المصدر"),
      el("div", { class: "search" }, el("input", { placeholder: "بحث في كل المقالات (نص أو وصف صورة)", value: q, oninput: (e) => { q = e.target.value; draw(); } })),
      el("div", { class: "chips" }, ...chips),
      brands.length ? el("div", { style: "margin:8px 0" }, brandSel) : null,
      el("div", { class: "tiny" }, arNum(list.length) + " مقال" + (list.length > 80 ? " — بيظهر أول ٨٠، استخدم البحث" : "")),
      ...(list.length ? list.slice(0, 80).map((p) => el("button", { class: "card tap block", style: "width:100%;text-align:right", onclick: () => openPost(p) },
        el("div", { class: "row between" },
          el("div", {}, el("h3", {}, p.title || "—"),
            el("div", { class: "tiny" }, [(p.labels || []).slice(0, 2).join(" · "), (p.brands || []).slice(0, 2).join(" · "), arNum((p.images || []).length) + " صورة"].filter(Boolean).join(" · "))),
          el("span", { class: "pill " + (p.image_only ? "warn" : "") }, p.image_only ? "المحتوى في الصور" : (KIND[p.kind] || ((p.labels || [])[0] || "مقال")))))) : [emptyState("مفيش مقال بالبحث ده.")]),
      el("div", { class: "tiny", style: "margin-top:12px" }, "المصدر: " + (d.source || "—"))
    );
  };
  draw();
  return page;
}
