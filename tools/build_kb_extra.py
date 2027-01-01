#!/usr/bin/env python3
"""يبني seed/diag/kb_extra.json من seed/diag/kb.json.

الفهرس الخفيف بتاع صاحب الباندل (kb_index.json) فيه صفوف الأكواد بس.
الشاشات التانية (البداية · العَرَض · اللمبات) محتاجة: أجهزة وأعراض وأنماط لمبات
وأسماء الأسباب. الملف ده فيه الحاجات دي بس — من غير أي كود — عشان أول فتحة تفضل صغيرة.
النصوص المتكررة متخزّنة مرة واحدة في `s` والصفوف بتشاور عليها برقم.
"""
import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "seed/diag/kb.json")
OUT = os.path.join(ROOT, "seed/diag/kb_extra.json")

k = json.load(open(SRC, encoding="utf-8"))

pool, ref = [], {}
def s(v):
    if v is None or v == "":
        return -1
    if v in ref:
        return ref[v]
    ref[v] = len(pool)
    pool.append(v)
    return ref[v]

devices = {}
for key, dev in (k.get("diagnosis") or {}).items():
    syms = []
    for sy in dev.get("symptoms") or []:
        syms.append({
            "k": sy.get("symptom_key"),
            "t": s(sy.get("symptom")),
            "c": s(sy.get("symptom_colloquial")),
            "a": [s(a) for a in (sy.get("aliases") or [])],
            "n": len(sy.get("causes") or []),
        })
    devices[key] = {"name": s(dev.get("device")), "symptoms": syms}

causes = {}
for dev in (k.get("diagnosis") or {}).values():
    for sy in dev.get("symptoms") or []:
        for c in sy.get("causes") or []:
            if c.get("id"):
                causes[c["id"]] = s(c.get("cause"))
for lst in (k.get("general_causes") or {}).values():
    for c in lst or []:
        if c.get("id"):
            causes[c["id"]] = s(c.get("cause"))

patterns = []
for p in k.get("indicator_patterns") or []:
    patterns.append({
        "pattern": p.get("pattern"), "color": p.get("color"),
        "meaning_ar": s(p.get("meaning_ar")), "check": s(p.get("check")),
        "how_to_exit": s(p.get("how_to_exit")), "indicator": s(p.get("indicator")),
        "brand": s(p.get("brand")), "device_key": p.get("device_key") or "",
        "related_symptom_key": p.get("related_symptom_key") or "",
    })

extra = {"v": 1, "s": pool, "devices": devices, "causes": causes, "patterns": patterns}

extra["component_library"] = k.get("component_library") or {}
extra["brand_schools"] = k.get("brand_schools") or {}
extra["platform_reference"] = k.get("platform_reference") or {}
extra["model_alias"] = k.get("model_alias") or {}
extra["cooling_faults"] = k.get("cooling_faults") or {}
extra["component_reference"] = k.get("component_reference") or []
extra["reference_tables"] = k.get("reference_tables") or []
extra["code_display_behavior"] = k.get("code_display_behavior") or []
extra["test_modes"] = k.get("test_modes") or []
extra["measurements"] = k.get("measurements") or []
extra["thermostat_families"] = k.get("thermostat_families") or []

json.dump(extra, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("kb_extra.json: %d components · %d tables" % (len(extra["component_reference"]), len(extra["reference_tables"])))
print("kb_extra.json: %d test_modes · %d measurements" % (len(extra["test_modes"]), len(extra["measurements"])))
print("kb_extra.json: %d devices · %d symptoms · %d causes · %d patterns · %d KB"
      % (len(devices), sum(len(d["symptoms"]) for d in devices.values()), len(causes),
         len(patterns), os.path.getsize(OUT) // 1024))

# ---------- ملفات أخف للشاشات ----------
# شاشة النتيجة بتفتح جهاز واحد بس، فمحتاجة ملف الجهاز ده لوحده مش الـdiagnosis كله.
DIAGDIR = os.path.join(ROOT, "seed/diag/diag")
os.makedirs(DIAGDIR, exist_ok=True)
written = []
for key, dev in (k.get("diagnosis") or {}).items():
    one = {
        "v": 1, "key": key, "device": dev.get("device") or "",
        "symptoms": dev.get("symptoms") or [],
        "general_causes": (k.get("general_causes") or {}).get(key) or [],
    }
    path = os.path.join(DIAGDIR, key + ".json")
    json.dump(one, open(path, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    written.append(("seed/diag/diag/%s.json" % key, os.path.getsize(path)))

# أسماء الأسباب لوحدها: شاشة الكود بتحتاجها ومش محتاجة الـkb التقيل
json.dump({"v": 1, "causes": causes},
          open(os.path.join(ROOT, "seed/diag/kb_causes.json"), "w", encoding="utf-8"),
          ensure_ascii=False, separators=(",", ":"))
written.append(("seed/diag/kb_causes.json", os.path.getsize(os.path.join(ROOT, "seed/diag/kb_causes.json"))))

# فهرس القياسات: level = model (قياس موديل بنقطة قياس) · family (قيمة عيلة) · document (قيمة دليل عام)
# التلاتة في ملف واحد، وكل واحد ليه قسمه في الشاشة — ممنوع تتحول قيمة عيلة لقياس موديل.
MFIELDS = ["level", "device", "brand", "model", "type", "point", "value", "unit", "tolerance", "method", "page", "source", "why",
           "tier", "vclass", "vbasis", "vnote"]
_vt = k.get("value_tiers") or {}
_vtiers = {c.get("component_id"): c for c in (_vt.get("components") or [])}
_mvolt = _vt.get("model_voltage") or {}
cl = k.get("component_library") or {}
comps = {c.get("component_id"): c for c in (cl.get("components") or [])}
mrows = []
for dc in (cl.get("device_components") or []):
    dname = (dc.get("device") or "").strip()
    if not dname:
        continue
    for cid in (dc.get("component_ids") or []):
        c = comps.get(cid)
        if not c:
            continue
        ctype = (c.get("component_type") or "").strip()
        if not ctype:
            continue
        for sp in (c.get("specs") or []):
            point = str(sp.get("measure_point") or "").strip()
            if not point:
                continue
            _t = _vtiers.get(cid) or {}
            _mv = _mvolt.get((dc.get("model") or "").strip()) or {}
            mrows.append(["model", dname, dc.get("brand") or "", dc.get("model") or "", ctype, point,
                          "" if sp.get("value") is None else str(sp.get("value")),
                          sp.get("unit") or "", sp.get("tolerance") or "",
                          sp.get("measure_method") or "", sp.get("source_page") or "", "", "",
                          _t.get("tier_for_own_model") or "model",
                          _t.get("voltage_class") or "unknown",
                          _mv.get("basis") or "",
                          _t.get("tier_note_ar") or ""])

labels = (cl.get("type_labels") or {})
_skipped_types = {}
def _type_ar(raw, fallback=""):
    """بنحوّل معرّف النوع الإنجليزي للاسم العربي من قاموس صاحب القاعدة نفسه.
       اللي مش في القاموس بيتمسك بره (مش بنخترع له اسم) وبيتسجل في التقرير."""
    raw = (raw or "").strip()
    if not raw:
        return (fallback or "").strip()
    if raw in labels:
        return labels[raw]
    _skipped_types[raw] = _skipped_types.get(raw, 0) + 1
    return ""

fam = k.get("family_values") or {}
for r in (fam.get("values") or []):
    _t = _type_ar(r.get("component_type"))
    if not _t:
        continue
    mrows.append(["family", (r.get("device") or "").strip(), (r.get("brand") or "").strip(), (r.get("model_label") or "").strip(),
                  _t, "", "" if r.get("value") is None else str(r.get("value")),
                  r.get("unit") or "", "", r.get("measure_method") or "", str(r.get("page") or ""),
                  (r.get("source_file") or "").split("/")[-1], r.get("why_family_ar") or "",
                  "reference", "unknown", "", ""])

doc = k.get("document_level_values") or {}
for r in (doc.get("values") or []):
    _t = _type_ar(r.get("type_id"), r.get("label_ar"))
    if not _t:
        continue
    mrows.append(["document", (r.get("device") or "").strip(), "", (r.get("source_title") or "").strip(),
                  _t, "",
                  "" if r.get("value") is None else str(r.get("value")),
                  r.get("unit") or "", "", r.get("measure_method") or "", str(r.get("page") or ""),
                  (r.get("source_file") or "").split("/")[-1], r.get("why_document_level_ar") or "",
                  "reference", "unknown", "", ""])

json.dump({"v": 2, "fields": MFIELDS, "rows": mrows},
          open(os.path.join(ROOT, "seed/diag/kb_measure.json"), "w", encoding="utf-8"),
          ensure_ascii=False, separators=(",", ":"))
written.append(("seed/diag/kb_measure.json", os.path.getsize(os.path.join(ROOT, "seed/diag/kb_measure.json"))))
if _skipped_types:
    print("kb_measure: %d صف اتساب لأن نوعه مش في قاموس الأنواع: %s" % (sum(_skipped_types.values()), _skipped_types))
print("kb_diag: %d ملف جهاز · kb_measure %d صف (موديل %d · عيلة %d · دليل %d)"
      % (len(written) - 2, len(mrows), len(mrows) - len(fam.get("values") or []) - len(doc.get("values") or []),
         len(fam.get("values") or []), len(doc.get("values") or [])))


# تير القيم وجهدها: مين قيمته من دليل موديله، ومين من موديل أمريكي، ومين مفيش له قيمة
tiers_out = {"v": 1, "model_voltage": {}, "components": {}}
for _m, _v in (_mvolt or {}).items():
    tiers_out["model_voltage"][_m] = {"class": _v.get("class") or "unknown", "basis": _v.get("basis") or ""}
for _cid, _t in (_vtiers or {}).items():
    tiers_out["components"][_cid] = {
        "vclass": _t.get("voltage_class") or "unknown",
        "own": _t.get("tier_for_own_model") or "model",
        "other": _t.get("tier_for_other_models") or "none",
        "note": _t.get("tier_note_ar") or "",
        "evidence": _t.get("voltage_evidence") or "",
    }
json.dump(tiers_out, open(os.path.join(ROOT, "seed/diag/kb_tiers.json"), "w", encoding="utf-8"),
          ensure_ascii=False, separators=(",", ":"))
written.append(("seed/diag/kb_tiers.json", os.path.getsize(os.path.join(ROOT, "seed/diag/kb_tiers.json"))))

# قايمة المكتبة أوفلاين: نضيف/نحدّث ملفات التشخيص
MAN = os.path.join(ROOT, "seed/lib_manifest.json")
try:
    man = json.load(open(MAN, encoding="utf-8"))
except FileNotFoundError:
    man = {"files": [], "total_bytes": 0}
files = [f for f in man.get("files", []) if not str(f.get("path", "")).startswith("./seed/diag/diag/")
         and f.get("path") not in ("./seed/diag/kb_causes.json", "./seed/diag/kb_measure.json")]
for rel, size in written:
    files.append({"path": "./" + rel, "bytes": size})
# ملفات الشجرة وخريطة الأسماء مش بيكتبها السكربت، بس لازم تكون في مكتبة الأوفلاين
for extra in ("seed/diag/symptoms.json", "seed/diag/device_name_map.json"):
    pth = os.path.join(ROOT, extra)
    if os.path.exists(pth) and not any(f.get("path") == "./" + extra for f in files):
        files.append({"path": "./" + extra, "bytes": os.path.getsize(pth)})
man["files"] = files
man["total_bytes"] = sum(int(f.get("bytes") or 0) for f in files)
json.dump(man, open(MAN, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("lib_manifest: %d ملف · %.1f ميجا" % (len(files), man["total_bytes"] / 1048576))

# تفاصيل الأكواد اللي الفهرس مش مغطيها (الخروج من الوضع · ملاحظة · أسباب · فعل الجهاز · إعادة الضبط).
# الفهرس هو الأول؛ الملف ده بيكمّل الفراغ بس — عشان شاشة الكود ماتحمّلش الـkb التقيل.
def _normc(c):
    return str(c or "").upper().replace("0X", "").replace(" ", "").strip()

IDX = os.path.join(ROOT, "seed/diag/kb_index.json")
col, idx_rows = {}, None
try:
    ji = json.load(open(IDX, encoding="utf-8"))
    col = {n: i for i, n in enumerate(ji.get("fields") or [])}
    idx_rows = {}
    for r in ji.get("codes") or []:
        idx_rows[str(r[col["brand"]] or "") + "|" + _normc(r[col["code"]])] = r
except FileNotFoundError:
    idx_rows = None

def _empty(row, name):
    if row is None or name not in col:
        return True
    v = row[col[name]]
    if name == "causes":
        return not (isinstance(v, list) and v)
    return v in (None, "")

gaps = []
for c in k.get("error_codes") or []:
    row = idx_rows.get((c.get("brand") or "") + "|" + _normc(c.get("code"))) if idx_rows is not None else None
    out = {"brand": c.get("brand") or "", "code": c.get("code") or ""}
    added = False
    for f in ("how_to_exit", "note", "machine_action", "reset"):
        if c.get(f) and _empty(row, f):
            out[f] = c[f]
            added = True
    if c.get("causes") and _empty(row, "causes"):
        out["causes"] = c["causes"]
        added = True
    if added:
        gaps.append(out)
json.dump({"v": 1, "codes": gaps}, open(os.path.join(ROOT, "seed/diag/kb_codes.json"), "w", encoding="utf-8"),
          ensure_ascii=False, separators=(",", ":"))
written.append(("seed/diag/kb_codes.json", os.path.getsize(os.path.join(ROOT, "seed/diag/kb_codes.json"))))
print("kb_codes.json: %d كود بيكمّل الفهرس" % len(gaps))

# منحنيات الحرارة: درجة → مقاومة (وجهد لو موجود). بتتعرض كجدول، مش نص.
CURVES = []
def _add_curves(brand, arr, kind):
    for c in (arr or []):
        pts = c.get("points") or []
        if not pts:
            continue
        rows = []
        has_v = False
        for p in pts:
            v = p.get("voltage")
            if v not in (None, ""):
                has_v = True
            rows.append([str(p.get("temp", "")), str(p.get("value", "")), "" if v is None else str(v), str(p.get("unit") or ""), str(p.get("page") or "")])
        CURVES.append({
            "brand": brand or "", "model": c.get("model") or "", "device": c.get("device") or "",
            "type": c.get("component_type") or "", "point": c.get("measure_point") or "",
            "temp_unit": (pts[0].get("temp_unit") or ""), "value_unit": (pts[0].get("unit") or ""),
            "page": str(c.get("page") or ""), "manual": (c.get("manual") or "").split("/")[-1],
            "has_voltage": has_v, "points": rows, "source_kind": kind,
        })

_add_curves("LG", (k.get("lg_values") or {}).get("curves"), "lg")
_add_curves("", (k.get("visual_values") or {}).get("curves"), "visual")
json.dump({"v": 1, "curves": CURVES}, open(os.path.join(ROOT, "seed/diag/kb_curves.json"), "w", encoding="utf-8"),
          ensure_ascii=False, separators=(",", ":"))
written.append(("seed/diag/kb_curves.json", os.path.getsize(os.path.join(ROOT, "seed/diag/kb_curves.json"))))
print("kb_curves.json: %d منحنى (%d فيهم جهد)" % (len(CURVES), sum(1 for c in CURVES if c["has_voltage"])))

# فهرس الأكواد: بيتولّد من الباندل نفسه (نفس أعمدة الفهرس القديم) عشان يفضل مطابق للباندل
IDXF = ["brand", "code", "meaning_ar", "device", "symptom_key", "is_fault", "how_to_exit", "note", "causes", "machine_action", "reset"]
idx_rows = []
for c in (k.get("error_codes") or []):
    idx_rows.append([
        c.get("brand") or "", c.get("code") or "", c.get("meaning_ar") or "", c.get("device") or "",
        c.get("symptom_key") or "", 1 if c.get("is_fault") else 0,
        c.get("how_to_exit") or "", c.get("note") or "", c.get("causes") or [],
        c.get("machine_action") or "", c.get("reset") or "",
    ])
json.dump({"schema": "ELECTROCARE_KB_INDEX", "version": 1, "built_at": k.get("built_at") or "",
           "note": "فهرس الأكواد — بيتولّد من الباندل", "fields": IDXF, "count": len(idx_rows), "codes": idx_rows},
          open(os.path.join(ROOT, "seed/diag/kb_index.json"), "w", encoding="utf-8"),
          ensure_ascii=False, separators=(",", ":"))
print("kb_index.json: %d كود · %d ماركة" % (len(idx_rows), len({r[0] for r in idx_rows})))

# منحنيات المنصة + عائلات الحساسات (v1.34): كل نقطة معاها اتفاق الموديلات
pv = k.get("platform_values") or {}
plat = []
for c in (pv.get("curves") or []):
    pts = []
    has_v = False
    has_agree = False
    for p in (c.get("points") or []):
        v = p.get("voltage")
        if v not in (None, ""):
            has_v = True
        ag = p.get("cross_model_agreement")
        ag = "" if ag is None else str(ag)
        try:
            if int(ag) > 1:
                has_agree = True
        except (TypeError, ValueError):
            pass
        pts.append([str(p.get("temp_F", "")), str(p.get("temp_C", "")), str(p.get("resistance", "")),
                    "" if v is None else str(v), ag])
    if not pts:
        continue
    plat.append({
        "scope": "platform", "id": c.get("curve_id") or "", "brand": c.get("brand") or "",
        "model": c.get("model_label") or c.get("model") or "", "device": c.get("device") or "",
        "type": c.get("label_ar") or c.get("type_id") or "", "point": c.get("measure_point") or "",
        "temp_unit": "°F", "value_unit": (c.get("unit") or ""), "has_voltage": has_v,
        "has_agreement": has_agree, "page": str(c.get("page") or ""),
        "manual": (c.get("source_file") or "").split("/")[-1],
        "note_ar": c.get("note_ar") or "", "confidence_note_ar": c.get("confidence_note_ar") or "",
        "points": pts,
    })
json.dump({"v": 2, "curves": CURVES, "platform_curves": plat},
          open(os.path.join(ROOT, "seed/diag/kb_curves.json"), "w", encoding="utf-8"),
          ensure_ascii=False, separators=(",", ":"))
written.append(("seed/diag/kb_curves.json", os.path.getsize(os.path.join(ROOT, "seed/diag/kb_curves.json"))))
print("kb_curves.json: %d منحنى موديل + %d منحنى منصة (أكبر %d نقطة)"
      % (len(CURVES), len(plat), max([len(c["points"]) for c in plat] or [0])))

# عائلات الحساسات: تلات عائلات، ممنوع تدمج
fams = []
for f in (pv.get("sensor_families") or []):
    fams.append({
        "family": f.get("family") or "", "name_ar": f.get("family_name_ar") or "",
        "ohm_at_77": f.get("signature_ohm_at_77F"),
        "device": f.get("device") or "", "label_ar": f.get("sensor_label_ar") or "",
        "points": [[str(p.get("temp_F", "")), str(p.get("resistance", "")), str(p.get("unit") or "")] for p in (f.get("points") or [])],
        "docs": f.get("documents_count") or 0,
        "merge_forbidden_ar": f.get("merge_forbidden_ar") or "",
    })
json.dump({"v": 1, "families": fams}, open(os.path.join(ROOT, "seed/diag/kb_sensors.json"), "w", encoding="utf-8"),
          ensure_ascii=False, separators=(",", ":"))
written.append(("seed/diag/kb_sensors.json", os.path.getsize(os.path.join(ROOT, "seed/diag/kb_sensors.json"))))
print("kb_sensors.json: %d عائلة" % len(fams))

def _clean_doc(t):
    """ممنوع اسم ملف خام في الواجهة: نشيل أي اسم ملف بينزّل بامتداد .pdf أو .docx ونلمّ الجملة."""
    import re as _re
    t = _re.sub(r"[:\s]*[\w\-./]+\.(pdf|docx|xlsx|doc)", "", t)
    t = t.replace("  ", " ").strip()
    t = _re.sub(r"[:\s]+$", "", t)
    return t if t else "دليل الصانع بيسمّي الموديلات دي مع بعض."

# ---------- مجموعات الموديلات (modelGroup): عرض وتنقّل بس، ممنوع تسريب قيمة ----------
mg = k.get("modelGroup") or {}
groups = mg.get("groups") or []
gout = []
for g in groups:
    ms = [str(m).strip() for m in (g.get("models") or []) if str(m).strip()]
    if len(ms) < 2:
        continue
    gout.append({
        "id": g.get("group_id") or "",
        "type": g.get("group_type") or "",
        "share": bool(g.get("value_sharing")),
        "brand": g.get("brand") or "",
        "models": ms,
        "basis": _clean_doc(g.get("basis_ar") or ""),
        "note": _clean_doc(g.get("note_ar") or ""),
    })
json.dump({"v": 1, "rule_ar": mg.get("display_rule_ar") or "",
           "title_ar": "موديلات اتذكرت في نفس الدليل",
           "groups": gout},
          open(os.path.join(ROOT, "seed/diag/kb_groups.json"), "w", encoding="utf-8"),
          ensure_ascii=False, separators=(",", ":"))
print("kb_groups.json:", len(gout), "مجموعة")

# ---------- تقسيم مكتبة المكوّنات: core خفيف + ملف قيم لكل جهاز ----------
import hashlib as _hl
_lib = (k.get("component_library") or {})
_comps = _lib.get("components") or []
_rows = _lib.get("device_components") or []
_byid = {}
for _c in _comps:
    _cid = _c.get("component_id") or ""
    if _cid:
        _byid[_cid] = _c
def _devkey(label):
    return "d" + _hl.sha1(str(label or "غير محدد").encode("utf-8")).hexdigest()[:8]
_buckets = {}
_order = []
_seen_ids = set()
for _r in _rows:
    _label = _r.get("device") or "مستوى الدليل (من غير جهاز)"
    _key = _devkey(_label)
    if _key not in _buckets:
        _buckets[_key] = {"key": _key, "label": _label, "models": [], "ids": []}
        _order.append(_key)
    _b = _buckets[_key]
    _ids = [i for i in (_r.get("component_ids") or []) if i in _byid]
    _b["models"].append({"m": _r.get("model") or "", "b": _r.get("brand") or "", "n": len(_ids), "ids": _ids})
    _b["ids"].extend(_ids)
    _seen_ids.update(_ids)
_orphans = [c for c in _comps if (c.get("component_id") or "") not in _seen_ids]
if _orphans:
    _key = _devkey("مستوى الدليل (من غير جهاز)")
    if _key not in _buckets:
        _buckets[_key] = {"key": _key, "label": "مستوى الدليل (من غير جهاز)", "models": [], "ids": []}
        _order.append(_key)
    _buckets[_key]["ids"].extend([c.get("component_id") for c in _orphans if c.get("component_id")])
    _orphans_by_model = {}
    for _c in _orphans:
        for _m in (_c.get("found_in") or [_c.get("model")]):
            _m = str(_m or "").strip()
            if _m:
                _orphans_by_model.setdefault(_m, []).append(_c.get("component_id"))
    for _m, _ids in _orphans_by_model.items():
        _buckets[_key]["models"].append({"m": _m, "b": "", "n": len(_ids), "ids": _ids})

# ---------- توحيد الموديلات: صف واحد لكل موديل ----------
# نفس الموديل ممكن يظهر في أكتر من صف (مستند/قسم مختلف) وبحروف أو مسافات مختلفة.
# بندمجه في صف واحد بمجموع مكوناته، من غير حذف أي مكوّن.
import unicodedata as _ud, re as _re
def _mkey(_s):
    _x = _ud.normalize("NFKC", str(_s or "")).strip().upper()
    return _re.sub(r"\s+", " ", _x)
_global_models = {}
for _key in _order:
    _b = _buckets[_key]
    _kept = []
    for _mm in _b["models"]:
        _k = _mkey(_mm["m"])
        if not _k:
            _kept.append(_mm)
            continue
        _mm["ids"] = list(dict.fromkeys(_mm["ids"]))
        if _k in _global_models:
            _t = _global_models[_k]
            for _i in _mm["ids"]:
                if _i not in _t["ids"]:
                    _t["ids"].append(_i)
            _t["n"] = len(_t["ids"])
            continue
        _global_models[_k] = _mm
        _kept.append(_mm)
    _b["models"] = _kept
print("توحيد الموديلات: %d صف → %d موديل" % (len(_rows), len(_global_models)))

VDIR = os.path.join(ROOT, "seed/diag/values")
os.makedirs(VDIR, exist_ok=True)
for _old in os.listdir(VDIR):
    if _old.endswith(".json"):
        os.remove(os.path.join(VDIR, _old))
CHUNK = 220
_idx_devices = []
_written = {}
for _key in _order:
    _b = _buckets[_key]
    _chunks = []
    _cur = {"ids": [], "models": []}
    for _mm in _b["models"]:
        _ids = [i for i in _mm["ids"] if i in _byid]
        if _cur["ids"] and len(_cur["ids"]) + len(_ids) > CHUNK:
            _chunks.append(_cur)
            _cur = {"ids": [], "models": []}
        _cur["ids"].extend(_ids)
        _cur["models"].append(_mm["m"])
        _mm["f"] = None
    if _cur["ids"]:
        _chunks.append(_cur)
    for _i, _ch in enumerate(_chunks):
        _fkey = "%s-%02d" % (_key, _i)
        _idset = set(_ch["ids"])
        # التير بيتحط جوه المكوّن نفسه: القيم والتير بيوصلوا مع بعض، ومفيش ملف 892 كيلو بيتحمّل كله
        _tmap = tiers_out["components"]
        json.dump({"v": 1, "device": _b["label"],
                   "components": [dict(c, tier=_tmap.get(c.get("component_id")))
                                  for c in _comps if (c.get("component_id") or "") in _idset]},
                  open(os.path.join(VDIR, _fkey + ".json"), "w", encoding="utf-8"),
                  ensure_ascii=False, separators=(",", ":"))
        _written[_fkey] = len(_ch["ids"])
        for _mm in _b["models"]:
            if _mm["m"] in _ch["models"] and _mm.get("f") is None:
                _mm["f"] = _fkey
    _idx_devices.append({"key": _key, "label": _b["label"], "models": _b["models"]})
# الأرقام اللي الشاشة بتعرضها بتتحسب من المصفوفات نفسها، مش من بلوك counts جوه الباندل
# (بلوك counts طلع فيه 3,291 و16,210 والباندل نفسه فيه 3,289 مكوّن و16,075 spec)
_counts = dict(_lib.get("counts") or {})
_counts["components"] = len(_comps)
_counts["device_models"] = len(_rows)
_counts["specs"] = sum(len(c.get("specs") or []) for c in _comps)
_counts["unique_models"] = len(_global_models)
_counts["family_models"] = sum(1 for _k in _global_models if _k.startswith("FAM-"))
_counts["single_models"] = _counts["unique_models"] - _counts["family_models"]
# خريطة التير بقت جوه ملفات القيم، فملف التير بيبقى خفيف (جهد الموديلات بس)
tiers_out["components"] = {}
json.dump(tiers_out, open(os.path.join(ROOT, "seed/diag/kb_tiers.json"), "w", encoding="utf-8"),
          ensure_ascii=False, separators=(",", ":"))
written = [(p_, sz) for (p_, sz) in written if p_ != "seed/diag/kb_tiers.json"]
written.append(("seed/diag/kb_tiers.json", os.path.getsize(os.path.join(ROOT, "seed/diag/kb_tiers.json"))))

json.dump({"v": 1, "devices": _idx_devices,
           "type_labels": _lib.get("type_labels") or {},
           "types_meta": _lib.get("types_meta") or [],
           "counts": _counts,
           "note": _lib.get("note") or "",
           "scope_note": _lib.get("scope_note") or "",
           "conflict_rule": _lib.get("conflict_rule") or "",
           "models_without_component_data": _lib.get("models_without_component_data") or [],
           "device_relabelled": _lib.get("device_relabelled") or [],
           "curve_policy": _lib.get("curve_policy") or ""},
          open(os.path.join(ROOT, "seed/diag/lib_index.json"), "w", encoding="utf-8"),
          ensure_ascii=False, separators=(",", ":"))
print("lib_index.json: %d جهاز · %d موديل · %d ملف قيم (أكبر %d KB)"
      % (len(_idx_devices), sum(len(d["models"]) for d in _idx_devices), len(_written),
         max([os.path.getsize(os.path.join(VDIR, f + ".json")) for f in _written] or [0]) // 1024))

# core: نشيل المكوّنات الثقيلة من kb_extra
_lib_core = {kk: vv for kk, vv in _lib.items() if kk not in ("components", "device_components")}
_ex = json.load(open(OUT, encoding="utf-8"))
_ex["component_library"] = _lib_core
json.dump(_ex, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("kb_extra.json (core): %d KB" % (os.path.getsize(OUT) // 1024))
