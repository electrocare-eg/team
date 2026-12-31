#!/usr/bin/env python3
"""فحص نصوص قاعدة التشخيص: أقواس مكسورة، اختصارات، قطع في آخر الكلمة."""
import json, re, sys
from pathlib import Path

KB = Path(__file__).resolve().parent.parent / "seed/diag/kb.json"
FIELDS = ("cause", "check", "meaning_ar", "field_note", "note", "symptom", "symptom_colloquial", "part")
TRUNC_END = ("إل", "وال", "بال", "فال", "كال", "لل", "ال")
problems = []

def check(path, text):
    if not isinstance(text, str) or not text.strip():
        return
    t = text.strip()
    if t.count("(") != t.count(")"):
        problems.append((path, "أقواس غير متوازنة", t[:90]))
    if "…" in t or "..." in t:
        problems.append((path, "نص مختصر بثلاث نقط", t[:90]))
    for m in re.finditer(r"\(([^)]*)\)", t):
        inner = m.group(1).strip()
        if len(inner) <= 3:
            problems.append((path, "قوس فيه " + str(len(inner)) + " حرف", t[:90]))
    for w in TRUNC_END:
        if t.endswith(" " + w):
            problems.append((path, "كلمة مقطوعة في الآخر: " + w, t[:90]))
    if re.search(r"\s{2,}", t):
        problems.append((path, "مسافات مكررة", t[:90]))

def walk(node, path):
    if isinstance(node, dict):
        for k, v in node.items():
            if k in FIELDS:
                check(path + "/" + k, v)
            else:
                walk(v, path + "/" + k)
    elif isinstance(node, list):
        for i, v in enumerate(node):
            walk(v, path + "/" + str(i))

kb = json.loads(KB.read_text())
walk(kb, "")
seen = set()
uniq = []
for p in problems:
    key = (p[1], p[2])
    if key in seen:
        continue
    seen.add(key)
    uniq.append(p)
print("إجمالي الملاحظات:", len(uniq))
from collections import Counter
print(Counter(p[1].split(":")[0] for p in uniq).most_common())
for p in uniq[:40]:
    print("-", p[1], "|", p[2][:80], "|", p[0][:70])
