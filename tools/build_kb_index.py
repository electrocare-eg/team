#!/usr/bin/env python3
"""يبني seed/diag/kb_index.json (خفيف) من seed/diag/kb.json.

شاشة البداية وشاشة العَرَض وشاشة الكود وشاشة اللمبات بتقرا الفهرس الخفيف ده بس.
الملف التقيل (kb.json) بيتحمّل وقت اللزوم لما الفني يفتح نتيجة عَرَض.
مفيش أي معلومة بتتغيّر أو تتضاف: نفس النصوص، بس النصوص المتكررة متخزّنة مرة واحدة
في جدول `s` والأكواد بتشاور عليها برقم — عشان الفني في القرية ينزّل أقل حجم ممكن.
"""
import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "seed/diag/kb.json")
OUT = os.path.join(ROOT, "seed/diag/kb_index.json")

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

codes = []
for c in k.get("error_codes") or []:
    row = {"b": c.get("brand") or "", "c": c.get("code") or "",
           "m": s(c.get("meaning_ar")), "d": s(c.get("device")),
           "x": s(c.get("how_to_exit")), "nt": s(c.get("note")),
           "cs": c.get("causes") or []}
    if c.get("is_fault") is not None:
        row["f"] = c.get("is_fault")
    codes.append(row)

patterns = []
for p in k.get("indicator_patterns") or []:
    patterns.append({
        "pattern": p.get("pattern"), "color": p.get("color"),
        "meaning_ar": s(p.get("meaning_ar")), "check": s(p.get("check")),
        "how_to_exit": s(p.get("how_to_exit")), "indicator": s(p.get("indicator")),
        "brand": s(p.get("brand")), "device_key": p.get("device_key") or "",
        "related_symptom_key": p.get("related_symptom_key") or "",
    })

index = {"v": 1, "s": pool, "devices": devices, "causes": causes,
         "codes": codes, "patterns": patterns}
json.dump(index, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("kb_index.json: %d devices · %d symptoms · %d codes · %d causes · %d patterns · %d strings · %d KB"
      % (len(devices), sum(len(d["symptoms"]) for d in devices.values()), len(codes), len(causes),
         len(patterns), len(pool), os.path.getsize(OUT) // 1024))
