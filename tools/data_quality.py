#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""تنظيم البيانات: جدول مطابقة ماركات واحد + فحص سلامة + كتلة dataQuality.
مفيش دمج ولا حذف — كل حاجة بتتسجل."""
import json, re, collections

SEED = "/workspace/team-app/seed/diagnosis.json"
d = json.load(open(SEED, encoding="utf-8"))


def skel(s):
    s = str(s or "")
    for ch in "أإآى": s = s.replace(ch, "ا")
    return re.sub(r"\s+", "", s.replace("ة", "ه")).lower()


# --- فهرس أسماء الماركات في المكتبة
by_alias = {}
for b in d["brands"]:
    for k in (b.get("Brand_Name_AR"), b.get("Brand_Name_EN")):
        if k: by_alias.setdefault(skel(k), b)

COMPOSITE = {  # لافتات فيها أكتر من ماركة — بتفضل زي ما هي، ومفيش دمج
    "شارب / تورنيدو": ["Sharp", "Tornado"],
    "توشيبا / شارب/تورنيدو": ["Toshiba", "Sharp", "Tornado"],
    "توشيبا ميديا": ["Toshiba", "Midea"],
    "هوفر / كاندي": ["Hoover", "Candy"],
    "برفليج / IEG / الكترولوكس": ["Electrolux"],
}


def resolve(label):
    label = str(label or "").strip()
    if not label: return None
    if label in COMPOSITE:
        ids = [by_alias[skel(x)]["Brand_ID"] for x in COMPOSITE[label] if skel(x) in by_alias]
        return {"canonical": " / ".join(COMPOSITE[label]), "brand_id": ",".join(ids), "multi": True}
    hit = by_alias.get(skel(label))
    if hit:
        return {"canonical": hit.get("Brand_Name_EN") or hit.get("Brand_Name_AR"), "brand_id": hit["Brand_ID"], "multi": False}
    return {"canonical": label, "brand_id": "", "multi": False}


# --- تطبيق جدول المطابقة على الأكواد
table = collections.defaultdict(lambda: {"codes": 0, "aliases": set(), "brand_id": "", "multi": False})
for c in d["faultCodes"]:
    label = c.get("Brand_Name_AR") or c.get("Brand_Name_EN") or ""
    r = resolve(label)
    if not r:
        c["Brand_Canonical"], c["Brand_ID_Ref"] = "", ""
        continue
    c["Brand_Canonical"], c["Brand_ID_Ref"] = r["canonical"], r["brand_id"]
    t = table[r["canonical"]]
    t["codes"] += 1; t["aliases"].add(label); t["brand_id"] = r["brand_id"]; t["multi"] = r["multi"]

# --- علامة التكرار الحرفي (بدون حذف)
sig = collections.defaultdict(list)
for c in d["faultCodes"]:
    sig[(c.get("Brand_Canonical") or c.get("Brand_Name_AR"), re.sub(r"\s", "", c["Fault_Code"]).upper(),
         c.get("Appliance_Name_AR"), c.get("Model_Group"), c.get("Manufacturer_Description"))].append(c)
dups = 0
for rows in sig.values():
    if len(rows) > 1:
        for extra in rows[1:]:
            extra["Duplicate_Flag"] = True
            if "صف مكرر" not in extra.get("Notes", ""):
                extra["Notes"] = (extra.get("Notes", "") + " صف مكرر حرفيًا من صورة تانية — مسجل ومش محذوف.").strip()
            dups += 1

# --- فحص السلامة
apps = {a["Appliance_Name_AR"] for a in d["appliances"]}
models = {m["Model_ID"] for m in d["models"]}
comps = d["components"]
cp_ids = sorted(int(re.sub(r"\D", "", c["Component_ID"])) for c in comps)
brand_name_issues = []
byar = collections.defaultdict(list)
for b in d["brands"]:
    if b.get("Brand_Name_AR"): byar[skel(b["Brand_Name_AR"])].append(b)
for k, v in byar.items():
    if len(v) > 1:
        brand_name_issues.append({"issue": "اسم ماركة مكرر", "names": [f'{x["Brand_Name_AR"]} ({x["Brand_ID"]} · {x.get("Brand_Name_EN") or "بدون اسم إنجليزي"})' for x in v],
                                  "note": "مش هدمج — محتاج قرار بلال"})

brand_questions = [
    {"label": "جيري", "looks_like": "Gree — جري", "decision": "منفصلة؟"},
    {"label": "جنرال", "looks_like": "جنرال إلكتريك — GE Appliances", "decision": "منفصلة؟"},
    {"label": "فستيل", "looks_like": "Vestel (مش موجودة في المكتبة)", "decision": "تضاف كماركة جديدة؟"},
    {"label": "برفليج / IEG", "looks_like": "مش معروفين في المكتبة", "decision": "إيه الاسم المعتمد؟"},
    {"label": "جي ام سي", "looks_like": "GMC؟", "decision": "إيه الاسم المعتمد؟"},
]

quality = {
    "generated_at": "2026-12-31",
    "counts": {
        "appliances": len(d["appliances"]), "brands": len(d["brands"]), "brands_without_en": sum(1 for b in d["brands"] if not b["Brand_Name_EN"]),
        "codes_rows": len(d["faultCodes"]),
        "codes_distinct_keys": len({(c.get("Brand_Canonical") or c.get("Brand_Name_AR"), re.sub(r"\s", "", c["Fault_Code"]).upper(), c.get("Appliance_Name_AR")) for c in d["faultCodes"]}),
        "codes_without_source": sum(1 for c in d["faultCodes"] if not c.get("Source_Document")),
        "codes_without_status": sum(1 for c in d["faultCodes"] if not c.get("Verification_Status")),
        "codes_without_brand": sum(1 for c in d["faultCodes"] if not (c.get("Brand_Name_AR") or c.get("Brand_Name_EN"))),
        "codes_without_appliance": sum(1 for c in d["faultCodes"] if not c.get("Appliance_Name_AR")),
        "codes_duplicate_rows": dups,
        "components": len(comps),
        "components_generic_symptom": sum(1 for c in comps if "حسب وظيفة" in str(c.get("Typical_Symptoms", ""))),
        "components_proposed_symptom": sum(1 for c in comps if "مقترحة" in str(c.get("Symptoms_Source", ""))),
        "components_orphan_appliance": sum(1 for c in comps if c["Appliance_Name_AR"] not in apps),
        "components_id_gaps": (cp_ids[-1] - cp_ids[0] + 1) - len(cp_ids),
        "measurements": len(d["measurements"]),
        "reference_values": len(d["modelReferenceValues"]),
        "reference_values_bad_model": sum(1 for r in d["modelReferenceValues"] if r.get("Model_ID") and r["Model_ID"] not in models),
        "reference_values_no_source": sum(1 for r in d["modelReferenceValues"] if not (r.get("Source_Document") or r.get("Source_ID"))),
        "flows": len(d["flows"]),
        "trees": d["symptomTrees"]["count"],
        "code_conflicts": len(d.get("faultCodeOverlaps") or []),
        "code_conflicts_open": sum(1 for o in (d.get("faultCodeOverlaps") or []) if "تعارض" in str(o.get("Status"))),
        "brand_name_issues": len(brand_name_issues),
    },
    "brandTable": [{"canonical": k, "brand_id": v["brand_id"], "aliases": sorted(v["aliases"]), "codes": v["codes"], "multi": v["multi"]}
                   for k, v in sorted(table.items(), key=lambda x: -x[1]["codes"])],
    "brandNameIssues": brand_name_issues,
    "brandQuestions": brand_questions,
}
d["dataQuality"] = quality
json.dump(d, open(SEED, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(json.dumps(quality["counts"], ensure_ascii=False, indent=1))
print("brand rows in table:", len(quality["brandTable"]))
print("dups marked:", dups)
