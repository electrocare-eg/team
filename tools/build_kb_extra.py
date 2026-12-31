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
extra["cooling_faults"] = k.get("cooling_faults") or []
extra["component_reference"] = k.get("component_reference") or []
extra["reference_tables"] = k.get("reference_tables") or []
extra["code_display_behavior"] = k.get("code_display_behavior") or []
extra["test_modes"] = k.get("test_modes") or []
extra["measurements"] = k.get("measurements") or []

json.dump(extra, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("kb_extra.json: %d components · %d tables" % (len(extra["component_reference"]), len(extra["reference_tables"])))
print("kb_extra.json: %d test_modes · %d measurements" % (len(extra["test_modes"]), len(extra["measurements"])))
print("kb_extra.json: %d devices · %d symptoms · %d causes · %d patterns · %d KB"
      % (len(devices), sum(len(d["symptoms"]) for d in devices.values()), len(causes),
         len(patterns), os.path.getsize(OUT) // 1024))
