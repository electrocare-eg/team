#!/usr/bin/env python3
"""Unify every imported dataset onto the two-axis library (device x content type).
Produces seed/library_extra.json: per device/type extra items that are not blog posts
(fault codes, symptom trees, compressors, technical references, question bank).
No invention: each item keeps its source values; unknown stays null.
"""
import json, re
from collections import defaultdict

TRANS = str.maketrans({"ة": "ه", "أ": "ا", "إ": "ا", "آ": "ا", "ى": "ي", "ؤ": "و", "ئ": "ي"})


def norm(s):
    s = re.sub(r"[\u064B-\u0652]", "", s or "")
    return re.sub(r"\s+", " ", s.translate(TRANS).lower())


DEV_KW = {
 "غسالة ملابس": ["غساله", "غسالات", "washing", "washer", "اتوماتيك", "فوق اتوماتيك"],
 "غسالة أطباق": ["اطباق", "dishwasher", "دش واشر"],
 "ثلاجة": ["ثلاجه", "تلاجه", "ثلاجات", "براد", "refrigerator", "fridge", "نوفروست"],
 "ديب فريزر": ["ديب فريزر", "فريزر ارضي", "deep freezer", "chest freezer"],
 "فريزر عرض": ["فريزر عرض", "ثلاجه عرض", "تجميد وعرض", "aht", "مالتا", "مالطا"],
 "مبرد مياه": ["كولدير", "مبرد مياه", "مبرد ميه", "water cooler"],
 "صانع الثلج": ["ايس ميكر", "صانع ثلج", "ice maker"],
 "تكييف": ["تكييف", "مكيف", "split", "سبليت", "شباك", "air condition"],
 "ميكروويف": ["ميكروويف", "ميكرويف", "microwave"],
 "بوتاجاز وفرن": ["بوتاجاز", "فرن", "cooker", "oven", "stove"],
 "سخان": ["سخان", "water heater"],
 "مجفف": ["مجفف", "dryer"],
 "أجهزة صغيرة": ["خلاط", "كاتيل", "غلايه", "مكنسه", "مروحه", "مكواه", "blender", "kettle", "vacuum"],
}
DEV_KW = {k: [norm(w) for w in v] for k, v in DEV_KW.items()}


def device_of(text):
    t = norm(text)
    best, score = None, 0
    for dev, words in DEV_KW.items():
        s = sum(t.count(w) for w in words)
        if s > score:
            best, score = dev, s
    return best


def main():
    diag = json.load(open("seed/diagnosis.json", encoding="utf-8"))
    comp = json.load(open("seed/compressors.json", encoding="utf-8"))
    refs = json.load(open("seed/refs.json", encoding="utf-8"))
    qs = json.load(open("seed/questions.json", encoding="utf-8"))

    codes = defaultdict(list)
    for c in diag.get("faultCodes", []):
        dev = device_of((c.get("Appliance_Name_AR") or "") + " " + (c.get("Manufacturer_Description") or ""))
        if not dev:
            continue
        codes[dev].append({
            "code": c.get("Fault_Code"),
            "desc": c.get("Manufacturer_Description") or None,
            "brand": c.get("Brand_Name_EN") or None,
            "models": (c.get("Model_Number") or "")[:300] or None,
            "action": (c.get("Repair_Action") or "")[:1200] or None,
            "verified": bool(c.get("Repair_Action")),
        })

    trees = defaultdict(list)
    for t in (diag.get("symptomTrees", {}) or {}).get("trees", []):
        dev = device_of(" ".join([t.get("title") or "", t.get("subtitle") or "", " ".join(t.get("keywords") or [])]))
        if not dev:
            dev = "غسالة ملابس" if set(t.get("machines") or []) & {"front", "top"} else "عام — متعدد الأجهزة"
        trees[dev].append({"id": t.get("id"), "title": t.get("title"), "subtitle": t.get("subtitle"),
                           "nodes": len(t.get("nodes") or {}), "proposed": "مقترحة" in (t.get("source") or "")})

    extra = {
        "meta": {"sources": ["seed/diagnosis.json", "seed/compressors.json", "seed/refs.json", "seed/questions.json"]},
        "devices": {},
        "standalone": {},
    }

    def slot(bucket, dev, typ):
        return bucket.setdefault(dev, {}).setdefault(typ, [])

    for dev, rows in codes.items():
        slot(extra["devices"], dev, "أكواد الأعطال").extend(rows)
    for dev, rows in trees.items():
        slot(extra["devices"], dev, "أكواد الأعطال").extend(
            [dict(r, kind="tree") for r in rows])
        for r in rows:
            r["kind"] = "tree"

    # compressors -> مكونات وأساسيات التبريد / الضاغطات
    slot(extra["standalone"], "مكونات وأساسيات التبريد", "الضاغطات").append(
        {"kind": "guide", "count": comp.get("total") or len(comp.get("compressors") or []),
         "route": "#/compressors", "title": "دليل الضواغط وبدائلها"})

    # technical references
    slot(extra["standalone"], "مكونات وأساسيات التبريد", "جداول وقياسات").extend([
        {"kind": "ref", "title": "ثرموستات (٨٠)", "count": len(refs.get("thermostats") or []), "route": "#/refs"},
        {"kind": "ref", "title": "مقاسات الكابيلاري", "count": len(refs.get("capillary") or []), "route": "#/refs"},
        {"kind": "ref", "title": "جدول المكثف", "count": len(refs.get("condenser") or []), "route": "#/refs"},
    ])
    slot(extra["standalone"], "إلكترونيات ولوحات تحكم", "الأساسيات").extend([
        {"kind": "ref", "title": "الرموز الإلكترونية (٥١)", "count": len(refs.get("electronics") or []), "route": "#/refs"},
        {"kind": "ref", "title": "قاموس دانفوس", "count": len(refs.get("danfoss") or {}), "route": "#/refs"},
    ])
    ac_faults = [e for e in (refs.get("errors") or []) if device_of(json.dumps(e, ensure_ascii=False)) in (None, "تكييف")]
    slot(extra["devices"], "تكييف", "أكواد الأعطال").append(
        {"kind": "ref", "title": "أعطال التكييف المرجعية (٢٤)", "count": len(ac_faults), "route": "#/refs"})

    # question bank by axis
    QMAP = {"hvac": ("تكييف", "تدريب"), "hvac_comprehensive_bank": ("تكييف", "تدريب"),
            "hvac_interviews": ("تكييف", "تدريب"), "electricity": ("إلكترونيات ولوحات تحكم", "الأساسيات"),
            "electronics": ("إلكترونيات ولوحات تحكم", "الأساسيات"), "mechanics": ("مكونات وأساسيات التبريد", "الضاغطات")}
    qcount = defaultdict(int)
    for q in qs.get("questions", []):
        qcount[q.get("c")] += 1
    for cat, (target, typ) in QMAP.items():
        if not qcount.get(cat):
            continue
        bucket = extra["devices"] if target in extra["devices"] or target not in ("إلكترونيات ولوحات تحكم", "مكونات وأساسيات التبريد") else extra["standalone"]
        slot(bucket, target, typ).append({"kind": "quiz", "title": "بنك أسئلة " + cat, "count": qcount[cat], "route": "#/training"})


    # فريزر عرض AHT — بيانات المصنع والوحدة المصوّرة
    try:
        aht = json.load(open("seed/display_freezer.json", encoding="utf-8"))
        models = sum(len(f.get("models") or []) for f in aht.get("families") or [])
        slot(extra["devices"], "فريزر عرض", "بيانات ومواصفات").append(
            {"kind": "guide", "title": "بيانات AHT — %d موديل (MALTA/PARIS/MANHATTAN/IBIZA) + لوحة MALTA 145 AD" % models,
             "count": models, "route": "#/aht"})
        slot(extra["devices"], "فريزر عرض", "الضاغطات").append(
            {"kind": "guide", "title": "ضاغطات R290 (SC12CNX / SC15CNX / SC18CNX / SC21CNX.2)",
             "count": len((aht.get("compressors_r290") or {}).get("items") or []), "route": "#/aht"})
        slot(extra["devices"], "فريزر عرض", "الكنترولر والإعدادات").append(
            {"kind": "guide", "title": "كنترولر AHT — أزرار وإذابة وأكواد",
             "count": len((aht.get("controller") or {}).get("error_codes") or []), "route": "#/aht"})
        slot(extra["devices"], "فريزر عرض", "الأعطال والإصلاح").append(
            {"kind": "guide", "title": "أعطال فريزر العرض بأعراضها وخطوات الفحص",
             "count": len(aht.get("common_faults") or []), "route": "#/aht"})
    except FileNotFoundError:
        pass
    out = {"meta": extra["meta"], "devices": {}, "standalone": {}, "counts": {}}
    for scope in ("devices", "standalone"):
        for dev, types in extra[scope].items():
            out[scope][dev] = {}
            for typ, items in types.items():
                items = [i for i in items if i]
                if not items:
                    continue
                out[scope][dev][typ] = items
    for scope in ("devices", "standalone"):
        for dev, types in out[scope].items():
            for typ, items in types.items():
                out["counts"][dev + "|" + typ] = sum(int(i.get("count") or 1) for i in items)

    json.dump(out, open("seed/library_extra.json", "w", encoding="utf-8"), ensure_ascii=False)
    print("devices:", {d: sum(len(v) for v in t.values()) for d, t in out["devices"].items()})
    print("standalone:", {d: sum(len(v) for v in t.values()) for d, t in out["standalone"].items()})
    print("counts sample:", list(out["counts"].items())[:8])


if __name__ == "__main__":
    main()
