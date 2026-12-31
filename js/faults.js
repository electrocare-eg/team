/* صفحة الأجهزة: جهاز → ماركة → (مجموعة موديل لاحقًا) → أكواد الأعطال.
   كل البيانات من seed/diag/kb_index.json المحلي. مفيش أي طلب شبكة وقت الاستخدام. */
import { el, arNum, appbar, emptyState, loadingState } from "./ui.js?v=423";
import { norm } from "./chat.js?v=423";

let IDX = null, IDXP = null, MAP = null, MAPP = null, PTS = null, PTSP = null;

/* أنواع القطع المتوقعة لكل (عائلة عطل + جهاز) — من نتيجة الشجرة نفسها، مش من فهرس الأكواد */
function kbParts() {
  if (PTS) return Promise.resolve(PTS);
  if (!PTSP) {
    PTSP = fetch("./seed/diag/symptoms.json?v=423")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j) return null;
        const map = new Map(); /* "machine|key" -> Map(type -> library_parts) */
        for (const sy of j.symptoms || []) {
          const key = String(sy.id || "").split("-").slice(2).join("-");
          if (!key) continue;
          for (const machine of sy.machines || []) {
            const mk = machine + "|" + key;
            if (!map.has(mk)) map.set(mk, new Map());
            const bucket = map.get(mk);
            for (const nd of Object.values(sy.nodes || {})) {
              if (nd.type !== "result") continue;
              for (const t of nd.part_types || []) {
                const name = t && t.type;
                if (!name) continue;
                const n = Number(t.library_parts || 0);
                bucket.set(name, Math.max(bucket.get(name) || 0, n));
              }
            }
          }
        }
        PTS = map;
        return PTS;
      })
      .catch(() => { PTSP = null; return null; });
  }
  return PTSP;
}

/* خريطة توحيد أسماء الأجهزة — من الباندل، ممنوع أي دمج من عندي */
function kbMap() {
  if (MAP) return Promise.resolve(MAP);
  if (!MAPP) {
    MAPP = fetch("./seed/diag/device_name_map.json?v=423")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j) return null;
        const byName = new Map();
        for (const v of j.variants || []) byName.set(v.name, v.canonical_id);
        const labels = new Map();
        for (const c of j.canonical_devices || []) labels.set(c.id, c.label_ar || c.id);
        MAP = { byName, labels, variants: j.variants || [] };
        return MAP;
      })
      .catch(() => { MAPP = null; return null; });
  }
  return MAPP;
}

function kbIdx() {
  if (IDX) return Promise.resolve(IDX);
  if (!IDXP) {
    IDXP = fetch("./seed/diag/kb_index.json?v=423")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j) return null;
        const f = j.fields || [];
        const c = {};
        f.forEach((n, i) => { c[n] = i; });
        const at = (r, n) => (c[n] != null && r[c[n]] != null ? String(r[c[n]]) : "");
        IDX = (j.codes || []).map((r) => ({
          brand: at(r, "brand"),
          code: at(r, "code"),
          meaning: at(r, "meaning_ar"),
          device: at(r, "device"),
          symptom: at(r, "symptom_key"),
          isFault: at(r, "is_fault") === "1",
          how: at(r, "how_to_exit"),
          note: at(r, "note"),
          action: at(r, "machine_action"),
          reset: at(r, "reset"),
        })).filter((x) => x.brand && x.code);
        return IDX;
      })
      .catch(() => { IDXP = null; return null; });
  }
  return IDXP;
}

const symLabel = (k) => {
  const m = {
    no_start: "مش بيبدأ", no_fill: "مش بيسحب مية", no_drain: "مش بيصرف", no_spin: "مش بيعصر",
    leak: "تسريب", noise: "صوت", vibration: "اهتزاز", heating: "تسخين", door: "الباب",
    sensor: "حساس", board: "بورد", motor: "موتور", drain: "صرف", fill: "تغذية",
  };
  return m[k] || "";
};

const oneLine = (t, n = 62) => {
  const s = String(t || "").replace(/\s+/g, " ").trim();
  if (s.length <= n) return s;
  const cut = s.lastIndexOf(" ", n);
  return s.slice(0, cut > 24 ? cut : n).trim() + "…";
};

const card = (row, likely) => {
  const more = el("div", { class: "cc-more", hidden: true },
    row.how ? el("div", { class: "cc-l" }, el("bdi", { dir: "auto", class: "bidi" }, row.how)) : null,
    row.action ? el("div", { class: "cc-l" }, el("bdi", { dir: "auto", class: "bidi" }, row.action)) : null,
    row.reset ? el("div", { class: "cc-l" }, el("bdi", { dir: "auto", class: "bidi" }, "إعادة الضبط: " + row.reset)) : null,
    row.note ? el("div", { class: "cc-s" }, el("bdi", { dir: "auto", class: "bidi" }, row.note)) : null,
    (likely && likely.length)
      ? el("div", { class: "cc-likely" },
          el("div", { class: "cc-h" }, "قطع محتملة لنوع العطل ده — مش القطعة المؤكدة للموديل"),
          ...likely.map((p) => el("div", { class: "tree-li" }, el("bdi", { dir: "auto", class: "bidi" },
            p.name + (p.n ? " — " + arNum(p.n) + " قطعة في المكتبة" : " — مفيش قطع مسجلة")))),
          el("div", { class: "cc-s" }, el("bdi", { dir: "auto", class: "bidi" }, "لازم تتأكد بالقياس وبالموديل قبل ما تطلب قطعة.")))
      : el("div", { class: "cc-s cc-parts" }, el("bdi", { dir: "auto", class: "bidi" }, "القطع مش مربوطة بالكود ده لسه")),
    row.device ? el("div", { class: "cc-s" }, el("bdi", { dir: "auto", class: "bidi" }, row.device)) : null);
  const btn = el("button", { class: "cc-btn", onclick: () => { more.hidden = !more.hidden; btn.textContent = more.hidden ? "تفاصيل" : "إخفاء"; } }, "تفاصيل");
  return el("div", { class: "chat-card code-card" },
    el("div", { class: "code-big" }, row.code),
    el("div", { class: "cc-t" }, el("bdi", { dir: "auto", class: "bidi" }, oneLine(row.meaning) || "غير موثق")),
    el("div", { class: "cc-s" }, el("bdi", { dir: "auto", class: "bidi" }, row.brand)),
    btn, more);
};

const searchBar = (onInput, initial = "") => {
  const input = el("input", { class: "tree-search", placeholder: "اكتب كود (E21) أو كلمة من المعنى (عصر)…", dir: "auto" });
  input.value = initial;
  input.addEventListener("input", () => onInput(input.value));
  return input;
};

/* البحث: الكود باللاتيني، أو أي كلمة عربية من المعنى/الملاحظة — بعد التطبيع */
function matches(row, q) {
  if (!q) return true;
  const raw = q.trim();
  const qn = norm(raw);
  if (!qn) return true;
  const code = row.code.toLowerCase().replace(/\s+/g, "");
  if (code.includes(raw.toLowerCase().replace(/\s+/g, ""))) return true;
  return norm([row.meaning, row.note, row.action, row.how].join(" ")).includes(qn);
}

/* ترتيب نتايج البحث: الكود المطابق بالظبط الأول، وبعده اللي بيبدأ بيه، وبعده معنى */
function searchRows(rows, q) {
  const raw = String(q || "").trim().toLowerCase().replace(/\s+/g, "");
  const hit = rows.filter((r) => matches(r, q));
  const rank = (r) => {
    const c = r.code.toLowerCase().replace(/\s+/g, "");
    if (c === raw) return 0;
    if (raw && c.startsWith(raw)) return 1;
    if (raw && c.includes(raw)) return 2;
    return 3;
  };
  return hit.sort((a, b) => rank(a) - rank(b) || a.code.length - b.code.length).slice(0, 60);
}

export async function renderDiagFaults(deviceArg, brandArg) {
  const page = el("div", { class: "page" }, loadingState("جاري التحميل…"));
  const all = await kbIdx();
  const map = await kbMap();
  if (!all) return el("div", { class: "page" }, appbar("الأجهزة", "#/diag"), emptyState("فهرس الأكواد مش محمّل."));

  /* الجهاز بقى بالمعرف القانوني؛ لو جاله اسم قديم بنحوّله بالخريطة */
  const rawDevice = deviceArg ? decodeURIComponent(deviceArg) : "";
  const device = rawDevice && map ? (map.labels.has(rawDevice) ? rawDevice : (map.byName.get(rawDevice) || rawDevice)) : rawDevice;
  const devLabel = (id) => (map && map.labels.get(id)) || id;
  const canonOf = (row) => (map ? (map.byName.get(row.device) || row.device) : row.device);
  const partsFor = await kbParts();
  const machineKeys = (canon) => {
    const out = [];
    if (!map || !map.variants) return out;
    for (const v of map.variants) if (v.canonical_id === canon && v.device_key_26) out.push(v.device_key_26);
    return [...new Set(out)];
  };
  const likelyFor = (row) => {
    if (!partsFor || !row.symptom) return [];
    const canon = canonOf(row);
    const keys = machineKeys(canon);
    const merged = new Map();
    const take = (mk) => {
      const b = partsFor.get(mk);
      if (!b) return;
      for (const [name, n] of b) merged.set(name, Math.max(merged.get(name) || 0, n));
    };
    for (const m of keys) take(m + "|" + row.symptom);
    if (!merged.size) {
      /* مفيش مطابقة للجهاز: نعرض العائلة نفسها من غير فلتر جهاز */
      for (const [mk, b] of partsFor) {
        if (!mk.endsWith("|" + row.symptom)) continue;
        for (const [name, n] of b) merged.set(name, Math.max(merged.get(name) || 0, n));
      }
    }
    return [...merged.entries()].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n).slice(0, 6);
  };
  const brand = brandArg ? decodeURIComponent(brandArg) : "";
  const back = device ? (brand ? "#/diag/faults/" + encodeURIComponent(device) : "#/diag/faults") : "#/diag";

  const body = el("div", {});
  let q = "";
  let brandFilter = brand || "";

  const renderBody = () => {
    /* ١) مستوى الأجهزة + بحث شامل */
    if (!device) {
      const devs = [...new Set(all.map(canonOf).filter(Boolean))].sort((a, b) => devLabel(a).localeCompare(devLabel(b), "ar"));
      const brands = [...new Set(all.map((r) => r.brand))].sort();
      const chips = el("div", { class: "tree-chips" },
        ...[["", "كل الماركات"], ...brands.map((b) => [b, b])].map(([k, name]) => el("button", {
          class: "tree-chip" + (k === brandFilter ? " on" : ""),
          onclick: (ev) => {
            brandFilter = k;
            [...chips.children].forEach((c) => c.classList.remove("on"));
            ev.currentTarget.classList.add("on");
            renderBody();
          },
        }, el("bdi", { dir: "auto", class: "bidi" }, name))));

      const pool = all.filter((r) => !brandFilter || r.brand === brandFilter);
      if (q.trim()) {
        const hits = searchRows(pool, q);
        body.replaceChildren(
          el("div", { class: "tree-count" }, arNum(hits.length) + " كود" + (hits.length === 60 ? " (أول ٦٠)" : "")),
          ...(hits.length ? hits.map((r) => card(r, likelyFor(r))) : [emptyState("مفيش كود بالكلمة دي.")]));
        return;
      }
      body.replaceChildren(
        chips,
        el("div", { class: "tree-count" }, arNum(devs.length) + " نوع جهاز · " + arNum(pool.length) + " كود"),
        ...devs.map((d) => {
          const n = pool.filter((r) => canonOf(r) === d).length;
          if (!n) return null;
          return el("button", {
            class: "ds-card tap block", style: "width:100%;text-align:right;margin-bottom:10px",
            onclick: () => { location.hash = "#/diag/faults/" + encodeURIComponent(d); },
          },
            el("div", { class: "t-title" }, el("bdi", { dir: "auto", class: "bidi" }, devLabel(d))),
            el("div", { class: "t-meta" }, arNum(n) + " كود"));
        }));
      return;
    }

    const pool = all.filter((r) => canonOf(r) === device && (!brandFilter || r.brand === brandFilter));

    /* ٢) مستوى الماركات جوه الجهاز */
    if (!brand) {
      const brands = [...new Set(pool.map((r) => r.brand))].sort();
      if (q.trim()) {
        const hits = searchRows(pool, q);
        body.replaceChildren(
          el("div", { class: "tree-count" }, arNum(hits.length) + " كود"),
          ...(hits.length ? hits.map((r) => card(r, likelyFor(r))) : [emptyState("مفيش كود بالكلمة دي في الجهاز ده.")]));
        return;
      }
      body.replaceChildren(
        el("div", { class: "tree-count" }, arNum(brands.length) + " ماركة · " + arNum(pool.length) + " كود"),
        ...brands.map((b) => el("button", {
          class: "ds-card tap block", style: "width:100%;text-align:right;margin-bottom:10px",
          onclick: () => { location.hash = "#/diag/faults/" + encodeURIComponent(device) + "/" + encodeURIComponent(b); },
        },
          el("div", { class: "t-title" }, b),
          el("div", { class: "t-meta" }, arNum(pool.filter((r) => r.brand === b).length) + " كود"))));
      return;
    }

    /* ٣) أكواد الماركة — مجمّعة بعائلة العَرَض، والبحث بيقطع المجموعة */
    const hits = q.trim() ? searchRows(pool, q) : pool;
    const groups = new Map();
    for (const r of hits) {
      const k = r.symptom || "";
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(r);
    }
    const blocks = [];
    for (const [k, rows] of [...groups.entries()].sort((a, b) => b[1].length - a[1].length)) {
      const label = symLabel(k);
      if (label) blocks.push(el("div", { class: "tree-h", style: "margin:12px 0 6px" }, el("bdi", { dir: "auto", class: "bidi" }, label + " · " + arNum(rows.length))));
      blocks.push(...rows.map((r) => card(r, likelyFor(r))));
    }
    body.replaceChildren(
      el("div", { class: "tree-count" }, arNum(hits.length) + " كود" + (brandFilter ? " · " + brandFilter : "")),
      ...(hits.length ? blocks : [emptyState("مفيش كود بالكلمة دي.")]));
  };

  const search = searchBar((v) => { q = v; renderBody(); });
  page.replaceChildren(appbar(device ? (brand || devLabel(device)) : "الأجهزة", back), search, body);
  renderBody();
  return page;
}
