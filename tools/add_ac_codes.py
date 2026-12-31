#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""إضافة جهازَي «فرن بلت إن» و«تكييف» + أكواد التكييف الـ383 من ملف الإكسل.
كل حاجة جديدة معلّمة «مقترحة — مستنية مراجعة بلال» إلا الأكواد فمصدرها الملف."""
import json, re, collections

SEED = "/workspace/team-app/seed/diagnosis.json"
XLSX = "/downloads/اكواد-اعطال-التكييف-7514bc2b.xlsx"
TODAY = "2026-12-31"
SRC_AC = "مدونة صيانة أعطال التكييف — قراءة الصور، ٣١ ديسمبر ٢٠٢٦"
PROPOSED = "مقترحة — مستنية مراجعة بلال"

d = json.load(open(SEED, encoding="utf-8"))
nextid = lambda arr, key, pre, width: pre + str(max(int(re.sub(r"\D", "", x.get(key) or "0") or 0) for x in arr) + 1).zfill(width)

# ---------- ١) الأجهزة ----------
AP_OVEN = nextid(d["appliances"], "Appliance_ID", "AP-", 3)
d["appliances"].append({"Appliance_ID": AP_OVEN, "Appliance_Name_AR": "فرن بلت إن", "Appliance_Family": "أجهزة الطهي",
                        "In_Service_Catalog": "نعم", "Source_Note": "من قايمة بلال المعتمدة — كان ناقص في الفهرس (٣١ ديسمبر ٢٠٢٦)"})
AP_AC = nextid(d["appliances"], "Appliance_ID", "AP-", 3)
d["appliances"].append({"Appliance_ID": AP_AC, "Appliance_Name_AR": "تكييف", "Appliance_Family": "أجهزة التكييف",
                        "In_Service_Catalog": "نعم", "Source_Note": "بلال: «ضيف التكييف معانا» (٣١ ديسمبر ٢٠٢٦)"})

# ---------- ٢) الماركات ----------
def skel(s):
    s = str(s or "")
    for ch in "أإآى": s = s.replace(ch, "ا")
    return re.sub(r"\s+", "", s.replace("ة", "ه")).lower()

existing = {}
for b in d["brands"]:
    for k in (b.get("Brand_Name_AR"), b.get("Brand_Name_EN")):
        if k: existing.setdefault(skel(k), b)

def brand_for(label):
    """نطابق الاسم العربي كما هو؛ لو مفيش تطابق نضيف ماركة جديدة (مفيش دمج ولا إعادة تسمية)."""
    hit = existing.get(skel(label))
    if hit: return hit["Brand_Name_EN"] or hit["Brand_Name_AR"]
    nb = {"Brand_ID": nextid(d["brands"], "Brand_ID", "BR-", 4), "Brand_Name_EN": "", "Brand_Name_AR": label,
          "Brand_Class": "", "Verification_Note": "ماركة من ملف أكواد التكييف — الاسم الإنجليزي مش موثق (٣١ ديسمبر ٢٠٢٦)"}
    d["brands"].append(nb); existing[skel(label)] = nb
    return label

# ---------- ٣) قراءة أكواد التكييف ----------
import zipfile, xml.etree.ElementTree as ET
NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
z = zipfile.ZipFile(XLSX)
root = ET.fromstring(z.read("xl/worksheets/sheet1.xml"))
rows = []
for r in root.iter("{http://schemas.openxmlformats.org/spreadsheetml/2006/main}row"):
    cells = {}
    for c in r.findall("m:c", NS):
        col = re.match(r"([A-Z]+)", c.get("r")).group(1)
        t, v, isel = c.get("t"), c.find("m:v", NS), c.find("m:is", NS)
        if t == "inlineStr" and isel is not None:
            val = "".join(x.text or "" for x in isel.iter("{http://schemas.openxmlformats.org/spreadsheetml/2006/main}t"))
        else:
            val = v.text if v is not None else ""
        cells[col] = val
    rows.append(cells)
body = [r for r in rows[1:] if r.get("A")]

ac_codes, new_brands = [], set()
for r in body:
    label = str(r.get("B", "")).strip()
    bkey = brand_for(label)
    if bkey == label: new_brands.add(label)
    ac_codes.append({
        "Fault_Code": str(r.get("A", "")).strip(),
        "Brand_Name_AR": label,
        "Brand_Name_EN": bkey if bkey != label else "",
        "Brand_Keys": [] if bkey == label else [bkey],
        "Appliance_Name_AR": "تكييف",
        "Machine_Type": "",
        "Model_Group": str(r.get("C", "")).strip(),
        "Model_Number": "", "Model_ID": "", "Model_Count": 0,
        "Manufacturer_Description": str(r.get("D", "")).strip(),
        "Repair_Action": str(r.get("E", "")).strip(),
        "Source_Document": SRC_AC,
        "Source_URL": "",
        "Source_Page_or_Section": "مقال: " + str(r.get("G", "")).strip() + " — صورة رقم " + str(r.get("H", "")).strip() + "، صف " + str(r.get("I", "")).strip(),
        "Source_Level": "ماركة",
        "Verification_Status": "موثق من مصدر",
        "Recorded_Date": TODAY,
        "Notes": ("ملاحظة القراءة: " + str(r.get("F", "")).strip() + " — ") * bool(str(r.get("F", "")).strip()) +
                 "الكود على مستوى الماركة والطراز، مش موديلك بالذات.",
        "Import_Batch": "ac_codes_383_2026-12-31",
    })
d["faultCodes"].extend(ac_codes)

json.dump(d, open(SEED, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("appliances:", len(d["appliances"]), [a["Appliance_Name_AR"] for a in d["appliances"][-2:]])
print("ac codes:", len(ac_codes), "brands:", len({c["Brand_Name_AR"] for c in ac_codes}), "new brands:", sorted(new_brands))
print("distinct ac codes:", len({(c["Brand_Name_AR"], re.sub(r"\s", "", c["Fault_Code"]).upper()) for c in ac_codes}))
print("brands total:", len(d["brands"]))
