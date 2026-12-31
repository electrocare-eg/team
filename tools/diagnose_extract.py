#!/usr/bin/env python3
"""يستخرج من مقالات الأعطال (جهاز → عَرَض → سبب → خطوة فحص) بدون أي تأليف.
كل صف لازم يكون مسنود لمقال حقيقي؛ اللي مش مقروء يتحط null."""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TM = json.loads((ROOT / "seed/testmode.json").read_text())
TAX = json.loads((ROOT / "seed/taxonomy.json").read_text())

DEV = {d["name"]: d for d in TAX["devices"]}

def posts_for(dev_names, type_kw):
    urls = {a["url"] for a in TAX["assign"]
            if a.get("device") in dev_names and type_kw in str(a.get("types"))}
    return [p for p in TM["posts"] if p["url"] in urls]

CODE_ROW = re.compile(r"^\s*([0-9]{1,3}|[A-Z][0-9]{1,2}|E\d{1,3})\s+(.{4,90}?)\s+(افحص.{3,120}|استبدل.{3,120}|غيّر.{3,120})\s*$")
SYMPTOM = re.compile(r"^\s*(?:ال|لا |عدم |مش )")
CHECK_WORDS = ("افحص", "قيس", "اختبر", "استبدل", "غيّر")

def main():
    devs = [n for n in DEV if "غسالة" in n] + [n for n in DEV if "تلاجة" in n or "فريزر" in n]
    out = {"devices": {}}
    for dname in devs:
        posts = posts_for([dname], "الأعطال")
        rows, symptoms = [], []
        for p in posts:
            text = p.get("text") or ""
            for line in text.splitlines():
                m = CODE_ROW.match(line)
                if m:
                    rows.append({"code": m.group(1), "fault": m.group(2).strip(),
                                 "check": m.group(3).strip(), "src": p["url"]})
                    continue
                s = line.strip()
                if 6 <= len(s) <= 60 and SYMPTOM.match(s) and not s.startswith("لا يوجد"):
                    symptoms.append({"text": s, "src": p["url"]})
        seen = set()
        uniq = []
        for r in rows:
            k = (r["code"], r["fault"])
            if k in seen: continue
            seen.add(k); uniq.append(r)
        out["devices"][dname] = {"posts": len(posts), "fault_rows": uniq, "symptoms": symptoms[:80]}
        print(f"{dname}: مقالات {len(posts)} · صفوف أعطال {len(uniq)} · أعراض {len(symptoms)}")
    if "--write" in sys.argv:
        (ROOT / "seed/diagnosis_raw.json").write_text(json.dumps(out, ensure_ascii=False, indent=1))
        print("كتبت seed/diagnosis_raw.json")

if __name__ == "__main__":
    main()
