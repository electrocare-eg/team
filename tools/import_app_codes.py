#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""استيراد أكواد الأعطال (تطبيق رموز أعطال غسالات 1.0.0) وأشجار التشخيص الـ11
في seed/diagnosis.json — بدون حذف أو إعادة ترقيم أو اختراع."""
import json, re, collections, sys

SEED = "/workspace/team-app/seed/diagnosis.json"
CODES = "/downloads/ElectroCare_Imported_FaultCodes_1003-a388382c.json"
SYMPTOMS = "/downloads/ElectroCare_Imported_Symptoms_11-d7582cd8.json"
SRC_DOC = "تطبيق رموز أعطال غسالات ١.٠.٠ — داتا مدمجة، ٣١ ديسمبر ٢٠٢٦"
TODAY = "2026-12-31"

dx = json.load(open(SEED, encoding="utf-8"))
codes_file = json.load(open(CODES, encoding="utf-8"))
sym_file = json.load(open(SYMPTOMS, encoding="utf-8"))

normcode = lambda c: re.sub(r"[\s\-_.]", "", str(c or "").upper())


def skel(s):
    s = str(s or "")
    s = re.sub(r"[\u064B-\u0652]", "", s)
    for ch in "أإآاىي":
        s = s.replace(ch, "")
    return re.sub(r"\s+", "", s.replace("ة", "ه"))


brand_by_ar = {}
for b in dx["brands"]:
    brand_by_ar.setdefault(skel(b["Brand_Name_AR"]), []).append(b["Brand_Name_EN"])

# ربط لافتات الملف بماركات الدليل — فقط لما الاسم يطابق (بعد تطبيع الحروف) أو تجزئة على "/" و"و"
MANUAL = {
    "بانسونيك": ["Panasonic"],
    "وايرلبول": ["Whirlpool"],
    "توشيبا ميديا": ["Toshiba", "Midea"],
    "هيتاشي اوروبا": ["Hitachi"],
    "هيتاشي اسيا": ["Hitachi"],
}


def brand_keys(label):
    if label in MANUAL:
        return sorted(set(MANUAL[label]))
    parts = [p.strip() for p in re.split(r"[/]| و ", label) if p.strip()]
    return sorted({x for p in parts for x in brand_by_ar.get(skel(p), [])})


MACHINE = {"front": "الغسالة الأوتوماتيك", "top": "الغسالة فوق الأوتوماتيك"}

existing_codes = list(dx.get("faultCodes") or [])
old_keys = {(o.get("Brand_Name_EN"), normcode(o.get("Fault_Code")), o.get("Appliance_Name_AR")) for o in existing_codes}

new_rows, skipped_images = [], []
for c in codes_file["codes"]:
    if c.get("isImage"):
        skipped_images.append(c)
        continue
    label = str(c["brand"]).strip()
    keys = brand_keys(label)
    appliance = MACHINE[c["machine"].strip()]
    group = str(c["modelGroup"]).strip()
    new_rows.append({
        "Fault_Code": str(c["code"]).strip(),
        "Brand_Name_AR": label,
        "Brand_Name_EN": keys[0] if len(keys) == 1 else "",
        "Brand_Keys": keys,
        "Appliance_Name_AR": appliance,
        "Machine_Type": c["machine"].strip(),
        "Model_Group": group,
        "Model_Number": "",
        "Model_ID": "",
        "Model_Count": 0,
        "Manufacturer_Description": str(c["desc"]).strip(),
        "Repair_Action": "",
        "Source_Document": SRC_DOC,
        "Source_URL": "",
        "Source_Page_or_Section": "داتا مدمجة في التطبيق — مجموعة: " + group,
        "Source_Level": "ماركة",
        "Verification_Status": "موثق من مصدر",
        "Recorded_Date": TODAY,
        "Notes": "الكود على مستوى الماركة (مجموعة الموديلات: " + group + ") — مش موديلك بالذات. المصدر تطبيق رموز أعطال غسالات ١.٠.٠.",
        "Import_Batch": "app_codes_1003_2026-12-31",
    })

# 1) تكرار داخل الملف: نفس (الماركة + الجهاز + الكود + المجموعة + المعنى)
sig = collections.Counter((r["Brand_Name_AR"], r["Machine_Type"], normcode(r["Fault_Code"]), r["Model_Group"], r["Manufacturer_Description"]) for r in new_rows)
dup_rows = sum(v - 1 for v in sig.values() if v > 1)

# 2) تعارض / تطابق مع الأكواد الـ43 القديمة (نفس الماركة + الكود + الجهاز)
index = collections.defaultdict(list)
for r in new_rows:
    for k in (r["Brand_Keys"] or [r["Brand_Name_AR"]]):
        index[(k, normcode(r["Fault_Code"]), r["Appliance_Name_AR"])].append(r)

CONFLICTS = {("LG", "tE")}  # مراجعة يدوية: CONTROL ERROR مقابل «مشكلة فى التسخين» — معنيان مختلفان
overlaps = []
for o in existing_codes:
    k = (o.get("Brand_Name_EN"), normcode(o.get("Fault_Code")), o.get("Appliance_Name_AR"))
    hits = index.get(k)
    if not hits:
        continue
    overlaps.append({
        "Brand_Name_EN": o.get("Brand_Name_EN"),
        "Fault_Code": o.get("Fault_Code"),
        "Appliance_Name_AR": o.get("Appliance_Name_AR"),
        "Old_Meaning": o.get("Manufacturer_Description") or "",
        "Old_Source": o.get("Source_Document") or "",
        "New_Meanings": [{"Model_Group": h["Model_Group"], "Meaning": h["Manufacturer_Description"]} for h in hits],
        "Status": "تعارض — محتاج قرار بلال" if (o.get("Brand_Name_EN"), o.get("Fault_Code")) in CONFLICTS else "متوافق — نفس المعنى بصياغة مختلفة",
        "Recorded_Date": TODAY,
    })

dx["faultCodes"] = existing_codes + new_rows
dx["faultCodeOverlaps"] = overlaps

# 3) أشجار التشخيص
safety = sym_file["safety"]
trees = []
for s in sym_file["symptoms"]:
    t = dict(s)
    t["Appliance_Names_AR"] = [MACHINE[m] for m in s["machines"] if m in MACHINE]
    t["Safety"] = safety
    t["Extra_Path"] = True
    t["Source_Document"] = SRC_DOC
    t["Recorded_Date"] = TODAY
    t["Source_Level"] = "ماركة"
    trees.append(t)
dx["symptomTrees"] = {"source": SRC_DOC, "safety": safety, "count": len(trees), "trees": trees}

json.dump(dx, open(SEED, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))

keys_all = {(r.get("Brand_Name_EN") or r.get("Brand_Name_AR"), normcode(r.get("Fault_Code")), r.get("Appliance_Name_AR")) for r in dx["faultCodes"]}
print("rows imported:", len(new_rows))
print("rows in faultCodes now:", len(dx["faultCodes"]), "(old", len(existing_codes), ")")
print("distinct keys now:", len(keys_all))
print("exact duplicate rows in file:", dup_rows)
print("image-pointer rows skipped:", len(skipped_images))
print("overlaps:", len(overlaps), collections.Counter(o["Status"] for o in overlaps))
print("trees:", len(trees))
print("file size MB:", round(len(open(SEED,'rb').read())/1048576, 2))
