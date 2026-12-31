#!/usr/bin/env python3
"""فحص قبل أي deploy للشاشات الجديدة: نص داخلي، تاريخ خام، صيغة جمع غلط، عنوان مكرر."""
import json, re, sys

FILES = ["js/app.js", "js/ui.js", "js/techguide.js", "js/models.js", "js/training.js",
         "js/refs.js", "js/compressors.js", "js/aht.js"]
BAD = ["من قواعد البيانات", "مراجعة بلال", "في الملف", "الملف مش موجود", "مفيش أي قيمة مخترعة",
       "النسخة 0.", "غير مؤكد على مستوى", "بصمة مقترحة", "مستنية", "البنك"]
ISO = re.compile(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}")
PLURAL = re.compile(r"(?<![\d\u0660-\u0669])([3-9]|10)\s*(صورة|سؤال|مقال)(?![\u0600-\u06FF])")
issues = []

def strip_comments(src):
    src = re.sub(r"/\*.*?\*/", lambda m: "\n" * m.group(0).count("\n"), src, flags=re.S)
    return re.sub(r"(?m)//.*$", "", src)

for f in FILES:
    src = strip_comments(open(f, encoding="utf-8").read())
    for w in BAD:
        for m in re.finditer(re.escape(w), src):
            issues.append((f, src.count("\n", 0, m.start()) + 1, f"نص داخلي «{w}»",
                           src[max(0, m.start() - 40):m.start() + 40].replace("\n", " ")))
    for m in ISO.finditer(src):
        issues.append((f, src.count("\n", 0, m.start()) + 1, "تاريخ ISO خام",
                       src[max(0, m.start() - 30):m.start() + 30].replace("\n", " ")))
    for m in PLURAL.finditer(src):
        issues.append((f, src.count("\n", 0, m.start()) + 1, f"جمع غلط «{m.group(0)}»",
                       src[max(0, m.start() - 30):m.start() + 40].replace("\n", " ")))

dups = []
for p in ["seed/archive_full.json", "seed/testmode.json"]:
    try:
        d = json.load(open(p, encoding="utf-8"))
    except FileNotFoundError:
        continue
    seen = {}
    for post in d.get("posts", []):
        t = (post.get("title") or "").strip()
        if t:
            seen[t] = seen.get(t, 0) + 1
    dups += [f"{p}: {t}" for t, n in seen.items() if n > 1]

if dups:
    print(f"تنبيه (مش فشل) — {len(dups)} عنوان متكرر في نفس الملف؛ ممنوع الدمج أو الحذف، فبيفرق بينهم سطر النوع/الجهاز:")
    for t in dups[:12]:
        print("   ", t[:90])
if issues:
    print(f"FAIL — {len(issues)} ملاحظة:")
    for f, line, kind, ctx in issues[:60]:
        print(f"  {f}:{line}  {kind}  |  {ctx[:90]}")
    sys.exit(1)
print("PASS — مفيش نص داخلي ولا تاريخ خام ولا جمع غلط.")
